import "../styles/Quiz.css";
import { useState } from "react";
import { supabase } from "../lib/supabaseClient";

function Quiz({ quiz, exitQuiz, user }) {
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [answers, setAnswers] = useState({});
  const [isFinished, setIsFinished] = useState(false);
  const [showStopSummary, setShowStopSummary] = useState(false);
  const [isSubmittingAnswer, setIsSubmittingAnswer] = useState(false);
  const [isSavingResult, setIsSavingResult] = useState(false);
  const [answerError, setAnswerError] = useState("");
  const [saveError, setSaveError] = useState("");

  const question = quiz.questions[currentQuestion];
  const imageAnswersAsLetters = Boolean(
    question.image && question.answers.some((answer) => typeof answer === "string" && !answer.trim()),
  );
  const selectedAnswer = answers[currentQuestion];
  const isAnswered = selectedAnswer !== undefined;
  const answeredCount = Object.keys(answers).length;
  const correctCount = Object.values(answers).filter((answer) => answer.is_correct).length;
  const isExamSimulation = quiz.type === "exam" && quiz.questions.length === 50;
  const scorePoints = quiz.questions.reduce((total, item, index) => (
    total + (answers[index]?.is_correct ? (item.points ?? 2) : 0)
  ), 0);
  const maximumPoints = quiz.questions.reduce((total, item) => total + (item.points ?? 2), 0);
  const didPass = scorePoints >= 51;

  async function selectAnswer(answerIndex) {
    if (isAnswered || isSubmittingAnswer) return;

    setIsSubmittingAnswer(true);
    setAnswerError("");

    try {
      const { data, error } = await supabase.rpc("submit_quiz_answer", {
        requested_question: question.id,
        submitted_index: answerIndex,
      });

      if (error) throw error;

      const result = Array.isArray(data) ? data[0] : data;
      if (!result) throw new Error("Nuk u mor p\u00ebrgjigje nga serveri.");

      setAnswers((previousAnswers) => ({
        ...previousAnswers,
        [currentQuestion]: { ...result, selectedIndex: answerIndex },
      }));
    } catch (error) {
      setAnswerError(error.message || "P\u00ebrgjigjja nuk u ruajt. Provo p\u00ebrs\u00ebri.");
    } finally {
      setIsSubmittingAnswer(false);
    }
  }

  function getAnswerClass(index) {
    if (!isAnswered) return "answerButton";
    if (index === selectedAnswer.correct_index) return "correct";
    if (index === selectedAnswer.selectedIndex) return "incorrect";
    return "answerButton";
  }

  function calculateScore() {
    return quiz.questions.reduce((total, currentQuestion, index) => {
      return total + (answers[index]?.is_correct ? 1 : 0);
    }, 0);
  }

  function finishQuiz() {
    if (isExamSimulation && answeredCount !== quiz.questions.length) {
      setAnswerError(`P\u00ebrgjigju t\u00eb gjitha ${quiz.questions.length} pyetjet p\u00ebr t\u00eb p\u00ebrfunduar simulimin.`);
      return;
    }
    setAnswerError("");
    setIsFinished(true);
  }

  async function saveExamResult() {
    if (!user || !isExamSimulation || answeredCount !== 50 || isSavingResult) return;

    setIsSavingResult(true);
    setSaveError("");

    try {
      const submittedAnswers = quiz.questions.map((item, index) => ({
        question_id: item.id,
        selected_index: answers[index].selectedIndex,
      }));
      const { error } = await supabase.rpc("save_exam_quiz_attempt", {
        requested_field: quiz.fieldId,
        submitted_answers: submittedAnswers,
        requested_subject: quiz.subjectId ?? null,
      });

      if (error) throw error;
      exitQuiz();
    } catch (error) {
      setSaveError(error.message || "Rezultati nuk u ruajt. Provo p\u00ebrs\u00ebri.");
    } finally {
      setIsSavingResult(false);
    }
  }

  function renderStopSummary() {
    if (!showStopSummary) return null;

    return (
      <div className="modalOverlay" role="presentation">
        <section className="exitModal stopQuizModal" role="dialog" aria-modal="true" aria-labelledby="stopQuizTitle">
          <h2 id="stopQuizTitle">P&#235;rmbledhje e kuizit</h2>
          {answeredCount === 0 ? (
            <p>Nuk ke dh&#235;n&#235; ende p&#235;rgjigje.</p>
          ) : (
            <p className="stopQuizScore">P&#235;rgjigje t&#235; sakta: <strong>{correctCount}</strong> nga <strong>{answeredCount}</strong> t&#235; p&#235;rgjigjura.</p>
          )}
          <p className="stopQuizProgress">Ke p&#235;rgjigjur {answeredCount} nga {quiz.questions.length} pyetje.</p>
          <p className="stopQuizSaveNote">Progresi nuk ruhet pasi del nga kuizi.</p>
          <div className="modalActions stopQuizActions">
            <button type="button" onClick={() => setShowStopSummary(false)}>Vazhdo kuizin</button>
            <button className="quitButton" type="button" onClick={exitQuiz}>Ndalo dhe kthehu</button>
          </div>
        </section>
      </div>
    );
  }

  if (isFinished) {
    if (isExamSimulation) {
      return (
        <div className="infoPanel examResultPanel">
          <section className={`examResultSummary ${didPass ? "examResultSummary--passed" : "examResultSummary--retry"}`}>
            <p className="examResultEyebrow">SIMULIMI P&#235;RFUNDOI</p>
            <h1>{scorePoints} / {maximumPoints} pik&#235;</h1>
            <p>{correctCount} nga 50 p&#235;rgjigje t&#235; sakta</p>
            <h2>{didPass ? "Urime! Keep it up!" : "Pa problem, ushtro dhe do t’ia dalësh."}</h2>
          </section>
          {saveError && <p className="quizMessage" role="alert">{saveError}</p>}
          <div className="examResultActions">
            <button className="saveExamResultButton" type="button" onClick={saveExamResult} disabled={!user || isSavingResult}>
              {isSavingResult ? "Duke ruajtur..." : "Ruaj rezultatin dhe kthehu"}
            </button>
            <button className="discardExamResultButton" type="button" onClick={exitQuiz}>Kthehu pa ruajtur</button>
          </div>
        </div>
      );
    }

    const score = calculateScore();
    return (
      <div className="infoPanel">
        <h1>Quiz Finished</h1>
        <h2>Your score: {score} / {quiz.questions.length}</h2>
        <button className="exitQuizButton" type="button" onClick={exitQuiz}>Kthehu te temat</button>
      </div>
    );
  }

  return (
    <div className="infoPanel">
      <h1 className="quizTitle">{quiz.title}</h1>
      <div className="quizTopBar">
        <div className="quizProgressInfo">
          <p>
            Pyetja {currentQuestion + 1} nga {quiz.questions.length}
            {quiz.fieldId === "specializimi" && ` · ${question.points} pikë`}
          </p>
          <span>{answeredCount} t&#235; p&#235;rgjigjura</span>
        </div>
      </div>
      <h2>{question.question}</h2>

      {question.image && (
        <img className="questionImage" src={question.image} alt={question.imageAlt || "Question illustration"} />
      )}
      {question.answers.map((answer, index) => (
        <button key={index} className={getAnswerClass(index)} onClick={() => selectAnswer(index)} disabled={isAnswered || isSubmittingAnswer}>
          {imageAnswersAsLetters ? String.fromCharCode(65 + index) : answer}
        </button>
      ))}
      {isSubmittingAnswer && <p className="answerStatus">Duke kontrolluar p&#235;rgjigjen...</p>}
      {answerError && <p className="quizMessage" role="alert">{answerError}</p>}
      {isAnswered && <p className="explanation"><strong>Explanation:</strong> {selectedAnswer.explanation}</p>}

      <div className="quizNavigation">
        <button onClick={() => setCurrentQuestion(currentQuestion - 1)} disabled={currentQuestion === 0}>Previous</button>
        {currentQuestion === quiz.questions.length - 1 ? (
          <button onClick={finishQuiz}>Finish Quiz</button>
        ) : (
          <button onClick={() => setCurrentQuestion(currentQuestion + 1)}>Next</button>
        )}
        <button className="stopQuizButton" type="button" onClick={() => setShowStopSummary(true)}>Ndalo kuizin</button>
      </div>
      {renderStopSummary()}
    </div>
  );
}

export default Quiz;
