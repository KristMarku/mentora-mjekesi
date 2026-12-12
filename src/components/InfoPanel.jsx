import "../styles/InfoPanel.css";

function InfoPanel({ currentNode, onStartQuiz, quizMessage, isLoadingQuiz }) {
  const titleClass = currentNode.type === "lesson"
    ? "topicTitle"
    : currentNode.type === "folder"
      ? "subjectTitle"
      : "";

  return (
    <div className="infoPanel">
      <h1 className={titleClass}>{currentNode.title}</h1>
      <p>{currentNode.description}</p>
      {quizMessage && <p className="quizMessage">{quizMessage}</p>}

      {currentNode.type === "lesson" && (
        <div className="testOptions">
          <button className="startButton" disabled={isLoadingQuiz} onClick={() => onStartQuiz(false)}>
            Start Test
          </button>
          <button className="shuffleButton" disabled={isLoadingQuiz} onClick={() => onStartQuiz(true)}>
            Shuffle Questions
          </button>
        </div>
      )}

      {currentNode.type === "exam" && (
        <button className="examButton" disabled={isLoadingQuiz} onClick={() => onStartQuiz()}>
          {isLoadingQuiz ? "Duke ngarkuar…" : "Start Exam"}
        </button>
      )}

      {currentNode.type === "trial" && (
        <button className="examButton" disabled={isLoadingQuiz} onClick={() => onStartQuiz()}>
          {isLoadingQuiz ? "Duke ngarkuar…" : "Fillo kuizin provë"}
        </button>
      )}
    </div>
  );
}

export default InfoPanel;
