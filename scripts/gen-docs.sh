#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

# 1. Localizar gomarkdoc en PATH o en GOPATH/bin
if command -v gomarkdoc >/dev/null 2>&1; then
  GOMARKDOC="$(command -v gomarkdoc)"
else
  GOPATH_DIR="$(go env GOPATH)"
  if [ -x "$GOPATH_DIR/bin/gomarkdoc" ]; then
    GOMARKDOC="$GOPATH_DIR/bin/gomarkdoc"
  else
    echo "Error: no se encontró 'gomarkdoc'. Instálalo con:" >&2
    echo "  go install github.com/princjef/gomarkdoc/cmd/gomarkdoc@latest" >&2
    exit 1
  fi
fi

MODULE_NAME="$(go list -m)"
REF_DIR="$REPO_ROOT/docs/src/content/docs/reference"

# 2. Limpiar y recrear docs/src/content/docs/reference/
rm -rf "$REF_DIR"
mkdir -p "$REF_DIR"

CARDS_TMP="$(mktemp)"
trap 'rm -f "$CARDS_TMP"' EXIT
COUNT=0

# 3. Recorrer paquetes Go relevantes ignorando docs/ y vendor/
while IFS='|' read -r IMPORT_PATH PKG_DIR PKG_NAME PKG_DOC; do
  [ -z "$IMPORT_PATH" ] && continue

  case "$IMPORT_PATH" in
    */docs|*/docs/*|*/vendor|*/vendor/*) continue ;;
  esac
  case "$PKG_DIR" in
    */docs|*/docs/*|*/vendor|*/vendor/*) continue ;;
  esac

  if ! ls "$PKG_DIR"/*.go >/dev/null 2>&1; then
    continue
  fi

  # 4. Ejecutar gomarkdoc y verificar símbolos exportados
  DOC_BODY="$("$GOMARKDOC" "$PKG_DIR")" || continue
  if ! printf '%s\n' "$DOC_BODY" | grep -Eq '^## (Constants|Variables|func |type )'; then
    echo "Omitiendo $IMPORT_PATH (sin símbolos exportados)"
    continue
  fi

  REL_IMPORT="${IMPORT_PATH#"$MODULE_NAME"/}"
  SLUG="$(printf '%s' "$REL_IMPORT" | tr '[:upper:]' '[:lower:]' | sed -E 's/[^a-z0-9]+/-/g; s/^-+|-+$//g')"
  [ -z "$SLUG" ] && SLUG="root"

  if [ -n "$PKG_DOC" ]; then
    DESC_TEXT="$(printf '%s\n' "$PKG_DOC" | head -n1)"
  else
    DESC_TEXT="Referencia automática de símbolos exportados para el paquete Go $IMPORT_PATH (package $PKG_NAME)."
  fi

  SAFE_TITLE="${IMPORT_PATH//\"/\\\"}"
  SAFE_DESC="${DESC_TEXT//\"/\\\"}"

  {
    printf '%s\n' '---'
    printf 'title: "%s"\n' "$SAFE_TITLE"
    printf 'description: "%s"\n' "$SAFE_DESC"
    printf '%s\n\n' '---'
    printf '%s\n' "$DOC_BODY"
  } > "$REF_DIR/$SLUG.md"

  printf '  <LinkCard title="%s" description="%s" href="/reference/%s/" />\n' "$SAFE_TITLE" "$SAFE_DESC" "$SLUG" >> "$CARDS_TMP"
  COUNT=$((COUNT + 1))
  echo "Generado reference/$SLUG.md ($IMPORT_PATH)"
done < <(go list -f '{{.ImportPath}}|{{.Dir}}|{{.Name}}|{{.Doc}}' ./...)

# 5. Generar página índice en reference/index.mdx
{
  cat <<EOF
---
title: Referencia de Paquetes Go
description: Documentación automática de símbolos exportados generada con gomarkdoc para el módulo $MODULE_NAME.
sidebar:
  order: 0
---

import { Aside, CardGrid, LinkCard } from '@astrojs/starlight/components';

<Aside type="note" title="Generación automática">
  Esta sección se genera automáticamente a partir de los comentarios GoDoc del módulo <code>$MODULE_NAME</code> ejecutando <code>scripts/gen-docs.sh</code> o <code>make docs-gen</code>. Los paquetes sin símbolos exportados (como <code>cmd/server</code>) se omiten para evitar páginas vacías.
</Aside>

## Paquetes documentados

<CardGrid>
EOF
  cat "$CARDS_TMP"
  printf '%s\n' '</CardGrid>'
} > "$REF_DIR/index.mdx"

echo "Generado reference/index.mdx ($COUNT paquetes documentados)"
