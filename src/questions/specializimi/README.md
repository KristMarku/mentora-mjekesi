# Specializimi question banks

Keep one JSON file per fund in this folder: `fondi-a.json` and `fondi-b.json`.

Each file has a `fondi` label and a `pjeset` array. Each part contains its
number, original question range, and `pyetjet` array. Questions use the shared
question fields (`id`, `question`, `answers`, `correct`, optional `explanation`)
and an integer `points` value from 1 to 3.

The importer creates this navigation:

- Specializimi
  - Fondi A
    - Pjesa 1, Pjesa 2, ...
  - Fondi B
    - Pjesa 1, Pjesa 2, ...

The single mixed simulation draws 50 questions from both funds. It chooses
equal counts of 1-point and 3-point questions, with the remaining questions
worth 2 points, so every generated simulation totals exactly 100 points.
