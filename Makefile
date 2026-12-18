.PHONY: docs-gen docs-dev docs-build build

ifeq ($(OS),Windows_NT)
	GEN_DOCS_CMD = powershell -NoProfile -ExecutionPolicy Bypass -File scripts/gen-docs.ps1
else
	GEN_DOCS_CMD = bash scripts/gen-docs.sh
endif

docs-gen:
	$(GEN_DOCS_CMD)

docs-dev:
	cd docs && npm run dev

docs-build: docs-gen
	cd docs && npm run build

build:
	cd web && npm install && npm run build
	go build -o opti-itam ./cmd/server
