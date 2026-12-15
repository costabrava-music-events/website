# Costa Brava Music Events — sitio web estático

El sitio público se sirve como HTML, CSS y JavaScript estáticos. Las páginas están en la raíz y en `ca/`, `en/` y `es/`; los recursos están en `assets/`.

## Tecnologías

- HTML estático para las páginas y formularios.
- Tailwind CSS compilado en `assets/css/tailwind.css`; `assets/css/tailwind.input.css` es el archivo de entrada visible.
- JavaScript compartido en `assets/js/` para navegación, traducciones, analítica y formularios.
- Alpine.js, Swiper, AOS y fuentes tipográficas cargados desde CDN.
- Firebase Auth y Firestore para la herramienta privada de presupuestos.

## Estructura

```text
/
  index.html                portada en español
  contact.html              contacto estático
  ca/                       páginas en catalán
  en/                       páginas en inglés
  es/                       páginas españolas de servicios y contenido
  assets/css/               CSS fuente y compilado
  assets/js/                interacciones compartidas
  assets/img/               imágenes, iconos y marcas
  presupuestos/             herramienta privada de presupuestos
  sitemap.xml               inventario de URLs públicas y alternativas
```

## Vista previa local

```bash
python3 -m http.server 4173
```

Después, abre `http://localhost:4173`.

## Publicación

GitHub Pages publica desde `main` y la raíz del repositorio. El workflow de pruebas no publica por sí mismo. `firebase.json` configura Firestore y autenticación, no Firebase Hosting. Consulta la evidencia y cómo verificar la revisión publicada en [Publicación y fuentes](docs/engineering/publication-and-content-sources.md).

## Comandos disponibles

`package.json` declara comandos de prueba. No declara un generador de páginas, un compilador CSS ni un comando de publicación.

La evidencia del inventario de contenido y los límites de verificación está en [`docs/engineering/publication-and-content-sources.md`](docs/engineering/publication-and-content-sources.md). Las medidas de peso local de favicon e imágenes están en [`docs/seo/mobile-image-payloads-2026-12-14.md`](docs/seo/mobile-image-payloads-2026-12-14.md).
