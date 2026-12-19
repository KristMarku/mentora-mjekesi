import { supabase } from "../lib/supabaseClient";

export async function loadFieldStructure(fieldId, { includeTrial = true } = {}) {
  const [{ data: field, error: fieldError }, { data: topics, error: topicsError }] =
    await Promise.all([
      supabase.from("fields").select("id, title").eq("id", fieldId).single(),
      supabase
        .from("topics")
        .select("id, title, parent_id, sort_order, is_free")
        .eq("field_id", fieldId)
        .order("sort_order"),
    ]);

  if (fieldError) throw fieldError;
  if (topicsError) throw topicsError;

  const topicRows = topics ?? [];
  const parentIds = new Set(topicRows.filter((topic) => topic.parent_id).map((topic) => topic.parent_id));
  const subjectRows = topicRows.filter((topic) => !topic.parent_id && parentIds.has(topic.id));
  const directTopicRows = topicRows.filter((topic) => !topic.parent_id && !parentIds.has(topic.id));
  const makeLesson = (topic) => ({
    id: topic.id,
    title: topic.title,
    type: "lesson",
    fieldId,
    topicId: topic.id,
    isFree: topic.is_free,
    sortOrder: topic.sort_order,
    description: topic.is_free
      ? "Kapitull falas për përdoruesit e regjistruar."
      : "Kapitull i përfshirë me akses të plotë.",
  });
  const topicNodes = [
    ...subjectRows.map((subject) => {
      const childTopics = topicRows
        .filter((topic) => topic.parent_id === subject.id)
        .sort((left, right) => left.sort_order - right.sort_order);
      return {
        id: subject.id,
        title: subject.title,
        type: "folder",
        fieldId,
        subjectId: subject.id,
        description: `Zgjidh një temë ose simulo provimin e ${subject.title.toLocaleLowerCase("sq-AL")}.`,
        children: [
          {
            id: `${subject.id}-exam`,
            title: `Provimi me 50 pyetje · ${subject.title}`,
            type: "exam",
            fieldId,
            subjectId: subject.id,
            description: `Simulim me 50 pyetje nga ${subject.title.toLocaleLowerCase("sq-AL")}.`,
          },
          ...childTopics.map(makeLesson),
        ],
      };
    }),
    ...directTopicRows.map(makeLesson),
  ].sort((left, right) => {
    const leftOrder = topicRows.find((topic) => topic.id === left.id)?.sort_order ?? 0;
    const rightOrder = topicRows.find((topic) => topic.id === right.id)?.sort_order ?? 0;
    return leftOrder - rightOrder;
  });
  if (fieldId === "specializimi") {
    topicNodes.filter((node) => node.type === "folder").forEach((fund) => {
      fund.children = fund.children.filter((child) => child.type !== "exam");
      fund.description = `Zgjidh një pjesë nga ${fund.title}.`;
    });
  }
  const hasTopics = topicNodes.length > 0;
  const trialQuestionCount = 50;

  return {
    id: field.id,
    title: field.title,
    type: "root",
    description: `Zgjidh kuizin provë ose një temë të ${field.title.toLocaleLowerCase("sq-AL")}.`,
    children: [
      ...(includeTrial && hasTopics ? [{
        id: `${fieldId}-trial`,
        title: `Kuizi provë · ${trialQuestionCount} pyetje`,
        type: "trial",
        fieldId,
        questionCount: trialQuestionCount,
        description: `Provo ${trialQuestionCount} pyetje nga tema e parë e kësaj fushe.`,
      }] : []),
      ...(hasTopics ? [{
        id: `${fieldId}-exam`,
        title: "Provimi me 50 pyetje · Të gjitha temat",
        type: "exam",
        fieldId,
        description: `Simulim me 50 pyetje të përzgjedhura nga të gjitha temat e ${field.title.toLocaleLowerCase("sq-AL")}.`,
      }] : []),
      ...(hasTopics ? [{
        id: `${fieldId}-topics`,
        title: "Temat",
        type: "folder",
        description: "Zgjidh një temë për të praktikuar pyetjet e saj.",
        children: topicNodes,
      }] : []),
    ],
  };
}
