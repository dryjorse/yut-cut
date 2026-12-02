import { useParams } from "react-router";
import { EditorScreen } from "@/features/editor";

export function EditorPage() {
  const { projectId = "" } = useParams();
  // key: при переходе к другому проекту редактор собирается заново.
  return <EditorScreen key={projectId} projectId={projectId} />;
}
