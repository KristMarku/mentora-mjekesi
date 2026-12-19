import { createClient } from "@supabase/supabase-js";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectUrl = process.env.VITE_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;

if (!projectUrl || !secretKey) {
  throw new Error("Set VITE_SUPABASE_URL and the private SUPABASE_SECRET_KEY in .env.local before importing.");
}

const supabase = createClient(projectUrl, secretKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const questionsDirectory = path.resolve(scriptDirectory, "../src/questions");
const fieldDefinitions = [
  { id: "pranimi", title: "Pranimi në Fakultetin e Mjekësisë" },
  { id: "licenca", title: "Provimi i Licencës" },
  { id: "specializimi", title: "Provimet e Specializimit" },
  { id: "stomatologji", title: "Stomatologjia" },
  { id: "farmaci", title: "Farmacia" },
  { id: "veterineri", title: "Veterinaria" },
];

function makeTitle(value) {
  return value
    .replace(/\.json$/i, "")
    .replace(/^\d+[-_.\s]*/, "")
    .replaceAll("-", " ")
    .replace(/\b\p{L}/gu, (letter) => letter.toLocaleUpperCase("sq-AL"));
}

async function upsertInBatches(table, rows, onConflict) {
  for (let offset = 0; offset < rows.length; offset += 400) {
    const { error } = await supabase
      .from(table)
      .upsert(rows.slice(offset, offset + 400), { onConflict });
    if (error) throw new Error(`Import failed for ${table}: ${error.message}`);
  }
}

const fields = [];
const topics = [];
const questionRows = [];
const keyRows = [];
const questionIds = new Set();

for (const field of fieldDefinitions) {
  const fieldDirectory = path.join(questionsDirectory, field.id);
  let entries;

  try {
    entries = await readdir(fieldDirectory, { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT") continue;
    throw error;
  }

  const fieldTopics = [];
  const fieldQuestions = [];
  const filesAndFolders = entries
    .filter((entry) => entry.isDirectory() || entry.isFile() && entry.name.toLowerCase().endsWith(".json"))
    .sort((left, right) => left.name.localeCompare(right.name));
  let topicOrder = 0;
  let veterinaryTrialQuestionsRemaining = field.id === "veterineri" ? 50 : 0;
  let firstQuestionTopic = true;

  if (field.id === "specializimi") {
    for (const entry of filesAndFolders.filter((item) => item.isFile())) {
      const fundData = JSON.parse(await readFile(path.join(fieldDirectory, entry.name), "utf8"));
      if (!fundData?.fondi || !Array.isArray(fundData.pjeset)) {
        throw new Error(`${entry.name} must contain fondi and pjeset.`);
      }
      const fundId = `${field.id}__fondi-${String(fundData.fondi).toLowerCase()}`;
      fieldTopics.push({
        id: fundId,
        field_id: field.id,
        parent_id: null,
        title: `Fondi ${fundData.fondi}`,
        sort_order: topicOrder++,
        is_free: false,
      });

      for (const part of fundData.pjeset) {
        if (!Number.isInteger(part.pjesa) || !Array.isArray(part.pyetjet)) {
          throw new Error(`Invalid part in ${entry.name}.`);
        }
        const partId = `${fundId}__pjesa-${part.pjesa}`;
        const result = importQuestionList({
          field,
          questions: part.pyetjet,
          topicId: partId,
          title: `Pjesa ${part.pjesa}`,
          parentId: fundId,
          sortOrder: part.pjesa - 1,
          isFree: firstQuestionTopic,
          isTrialTopic: firstQuestionTopic,
          questionIds,
        });
        fieldTopics.push(result.topic);
        fieldQuestions.push(...result.questions);
        keyRows.push(...result.keys);
        firstQuestionTopic = false;
      }
    }

    if (fieldQuestions.length > 0) {
      fields.push({ ...field, sort_order: fieldDefinitions.findIndex((item) => item.id === field.id) });
      topics.push(...fieldTopics);
      questionRows.push(...fieldQuestions);
    }
    continue;
  }

  for (const entry of filesAndFolders) {
    if (entry.isDirectory()) {
      const subjectDirectory = path.join(fieldDirectory, entry.name);
      const fileNames = (await readdir(subjectDirectory, { withFileTypes: true }))
        .filter((file) => file.isFile() && file.name.toLowerCase().endsWith(".json"))
        .map((file) => file.name)
        .sort((left, right) => left.localeCompare(right));
      if (fileNames.length === 0) continue;

      const subjectId = `${field.id}__${entry.name}`;
      fieldTopics.push({
        id: subjectId,
        field_id: field.id,
        parent_id: null,
        title: makeTitle(entry.name),
        sort_order: topicOrder++,
        is_free: false,
      });

      for (const [childOrder, fileName] of fileNames.entries()) {
        const result = await importTopicFile({
          field,
          filePath: path.join(subjectDirectory, fileName),
          fileName,
          parentId: subjectId,
          sortOrder: childOrder,
          isFree: childOrder === 0,
          isTrialTopic: firstQuestionTopic,
          questionIds,
        });
        fieldTopics.push(result.topic);
        fieldQuestions.push(...result.questions);
        keyRows.push(...result.keys);
        firstQuestionTopic = false;
      }
      continue;
    }

    const sortOrder = topicOrder++;
    const isVeterinaryTrialTopic = field.id === "veterineri" && veterinaryTrialQuestionsRemaining > 0;
    const trialQuestionCount = isVeterinaryTrialTopic ? veterinaryTrialQuestionsRemaining : 50;
    const result = await importTopicFile({
      field,
      filePath: path.join(fieldDirectory, entry.name),
      fileName: entry.name,
      parentId: null,
      sortOrder,
      isFree: firstQuestionTopic,
      isTrialTopic: field.id === "veterineri" ? isVeterinaryTrialTopic : firstQuestionTopic,
      trialQuestionCount,
      questionIds,
    });
    if (field.id === "veterineri" && isVeterinaryTrialTopic) {
      veterinaryTrialQuestionsRemaining -= result.questions.filter((question) => question.is_trial).length;
    }
    fieldTopics.push(result.topic);
    fieldQuestions.push(...result.questions);
    keyRows.push(...result.keys);
    firstQuestionTopic = false;
  }

  if (fieldQuestions.length === 0) continue;
  fields.push({ ...field, sort_order: fieldDefinitions.findIndex((item) => item.id === field.id) });
  topics.push(...fieldTopics);
  questionRows.push(...fieldQuestions);
}

if (fields.length === 0) throw new Error("No question files were found in src/questions.");

await upsertInBatches("fields", fields, "id");
await upsertInBatches("topics", topics, "id");
await upsertInBatches("questions", questionRows, "id");
await upsertInBatches("question_keys", keyRows, "question_id");

console.log(`Imported ${fields.length} exam paths, ${topics.length} subjects/topics, and ${questionRows.length} questions.`);

async function importTopicFile({ field, filePath, fileName, parentId, sortOrder, isFree, isTrialTopic, trialQuestionCount = 50, questionIds }) {
  const questions = JSON.parse(await readFile(filePath, "utf8"));
  if (!Array.isArray(questions)) throw new Error(`${filePath} must contain a JSON array.`);

  const topicId = `${field.id}__${parentId ? `${parentId.replace(`${field.id}__`, "")}__` : ""}${fileName.replace(/\.json$/i, "")}`;
  return importQuestionList({ field, questions, topicId, title: makeTitle(fileName), parentId, sortOrder, isFree, isTrialTopic, trialQuestionCount, questionIds });
}

function importQuestionList({ field, questions, topicId, title, parentId, sortOrder, isFree, isTrialTopic, trialQuestionCount = 50, questionIds }) {
  const topic = {
    id: topicId,
    field_id: field.id,
    parent_id: parentId,
    title,
    sort_order: sortOrder,
    is_free: isFree,
  };

  const rows = [];
  const keys = [];
  questions.forEach((question, questionIndex) => {
    if (
      !question.id ||
      questionIds.has(String(question.id)) ||
      typeof question.question !== "string" ||
      !Array.isArray(question.answers) ||
      !Number.isInteger(question.correct) ||
      question.correct < 0 ||
      question.correct >= question.answers.length ||
      (question.points !== undefined && (!Number.isInteger(question.points) || question.points < 1 || question.points > 3))
    ) {
      throw new Error(`Invalid or duplicate question in ${topicId}, item ${questionIndex + 1}.`);
    }
    questionIds.add(String(question.id));

    rows.push({
      id: String(question.id),
      field_id: field.id,
      topic_id: topicId,
      prompt: question.question,
      choices: question.answers,
      image: question.image ?? null,
      image_alt: question.imageAlt ?? null,
      points: Number.isInteger(question.points) ? question.points : 2,
      sort_order: questionIndex,
      is_trial: isTrialTopic && questionIndex < trialQuestionCount,
    });
    keys.push({
      question_id: String(question.id),
      correct_index: question.correct,
      explanation: question.explanation ?? null,
    });
  });

  return { topic, questions: rows, keys };
}
