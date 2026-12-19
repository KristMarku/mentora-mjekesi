# Question banks

Add one folder per exam path. Licenca, Stomatologjia, Farmacia, and Veterinaria topics are JSON files directly inside `licenca`, `stomatologji`, `farmaci`, and `veterineri`. Pranimi uses one subject subfolder per subject (`biologji`, `fizike`, `kimi`), with one JSON file per topic inside that subject folder. File names sort alphabetically and determine order; numeric prefixes set order but are omitted from the displayed topic title. The first topic in each exam path is the free topic. The guest trial uses up to 50 questions from the first topic; Veterinaria takes any remaining trial questions from the second topic.

Each file must contain a JSON array in this format:

```json
[
  {
    "id": "pranimi-biologji-001",
    "question": "Question text",
    "answers": ["Choice A", "Choice B", "Choice C", "Choice D"],
    "correct": 0,
    "explanation": "Why this answer is correct."
  }
]
```

`correct` is a zero-based answer index. `image` and `imageAlt` are optional. IDs must be unique across all exam paths. The first 50 questions in the first sorted topic of an exam path become its guest trial. Pranimi has a mixed 50-question exam across all subjects, plus a separate 50-question exam in each subject.
