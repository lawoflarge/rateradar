import type { Thing, WithContext } from "schema-dts";

/**
 * Renders a JSON-LD <script>. Typed via schema-dts so the object shape is
 * checked at compile time. Escape HTML delimiters even in nested feed values.
 */
export function JsonLd<T extends Thing>({ data }: { data: WithContext<T> }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}
