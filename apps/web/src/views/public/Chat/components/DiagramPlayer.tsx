import MermaidDiagram from "../../../../components/ui/MermaidDiagram";
export default function DiagramPlayer({ data }: { data: unknown }) {
  if (!data || typeof data !== "object" || !("code" in data) || typeof data.code !== "string")
    return null;
  return <MermaidDiagram code={data.code} />;
}
