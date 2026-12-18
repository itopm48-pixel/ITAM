// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

// https://astro.build/config
export default defineConfig({
	integrations: [
		starlight({
			title: 'Opti ITAM',
			description: 'Documentación técnica, arquitectura y referencia de paquetes Go de Opti ITAM.',
			defaultLocale: 'root',
			locales: {
				root: {
					label: 'Español',
					lang: 'es',
				},
			},
			social: [
				{
					icon: 'github',
					label: 'GitHub',
					href: 'https://github.com/itopm48-pixel/ITAM',
				},
			],
			sidebar: [
				{
					label: 'Inicio / Guías',
					items: [{ autogenerate: { directory: 'guides' } }],
				},
				{
					label: 'Referencia de Paquetes',
					items: [{ autogenerate: { directory: 'reference' } }],
				},
			],
		}),
	],
});
