# Internationalization

Interface text comes from the translation catalog. The Proust corpus stays in French, including saved selections and previews.

## How text reaches the interface

~~~mermaid
flowchart LR
    A["fr.json translation catalog"] --> B["i18next"]
    B --> C["React components"]
    B --> D["Validation functions"]
~~~

Components use `useTranslation()`. Plain functions use the initialized i18next instance and `i18n.t(...)`.

Keys belong to the component that owns the text. Share a key only when it serves the same interface role in each place. Labels, errors, toasts and accessible names all use the catalog.

## Current scope

Only French is available. The project has no language switcher or locale-based URLs yet. Catalog keys are maintained by hand. A search for accented characters can help find hardcoded text, but does not detect every case.

See the [catalog](../../apps/frontend/src/locales/fr.json) for the current keys.
