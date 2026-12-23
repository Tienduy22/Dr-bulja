/* Shared static-site entry: page-specific interactive code remains in assets/pages/<page>/site.js. */
(() => { const p = document.body?.dataset?.page; if (p) document.documentElement.dataset.drbuljaPage = p; })();
