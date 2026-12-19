import { useEffect, useState } from "react";

import Navigation from "../components/Navigation";
import InfoPanel from "../components/InfoPanel";
import Quiz from "../components/Quiz";
import PackageAccessModal from "../components/PackageAccessModal";
import UserMenu from "../components/UserMenu";
import generateQuiz from "../utils/generateQuiz";

import "../styles/Home.css";

function getLessonNodes(nodes = []) {
  return nodes.flatMap((node) => node.type === "lesson"
    ? [node]
    : getLessonNodes(node.children ?? []));
}

function containsFreeLesson(node) {
  return node.type === "lesson"
    ? node.isFree
    : (node.children ?? []).some(containsFreeLesson);
}

function Home({ structure, initialNodeType, user, username, hasFullAccess, onChangeField, onSignIn, onSignOut, onOpenResults, theme, onToggleTheme }) {
  const initialNode = initialNodeType
    ? structure.children?.find((item) => item.type === initialNodeType) ?? structure
    : structure;
  const [currentNode, setCurrentNode] = useState(initialNode);
  const [history, setHistory] = useState([]);
  const [direction, setDirection] = useState("forward");
  const [quiz, setQuiz] = useState(null);
  const [quizMessage, setQuizMessage] = useState("");
  const [isPackageModalOpen, setIsPackageModalOpen] = useState(false);
  const [isLoadingQuiz, setIsLoadingQuiz] = useState(initialNodeType === "trial");
  const trialNode = structure.children?.find((item) => item.type === "trial");
  const examNode = structure.children?.find((item) => item.type === "exam");
  const topicFolder = structure.children?.find((item) => item.type === "folder");
  const topicNodes = topicFolder?.children ?? [];
  const lessonNodes = getLessonNodes(topicNodes);
  const freeTopic = lessonNodes.find((item) => item.isFree);
  const otherTopics = lessonNodes.filter((item) => item.id !== freeTopic?.id);
  const hasSubjectFolders = topicNodes.some((item) => item.type === "folder");

  useEffect(() => {
    if (initialNodeType !== "trial") return undefined;

    const trialNode = structure.children?.find((item) => item.type === "trial");
    if (!trialNode) return undefined;

    let isCurrent = true;
    generateQuiz(trialNode, structure)
      .then((generatedQuiz) => {
        if (!isCurrent) return;
        if (generatedQuiz) setQuiz(generatedQuiz);
        else setQuizMessage("Nuk u gjetën pyetjet e kuizit provë.");
      })
      .catch((error) => isCurrent && setQuizMessage(error.message || "Kuizi provë nuk u ngarkua."))
      .finally(() => isCurrent && setIsLoadingQuiz(false));

    return () => { isCurrent = false; };
  }, [initialNodeType, structure]);

  function handleClick(item) {
    setDirection("forward");

    if (item.type === "lesson" && !hasFullAccess) {
      if (!item.isFree) {
        setIsPackageModalOpen(true);
        return;
      }
    }

    setQuizMessage("");
    setHistory([...history, currentNode]);
    setCurrentNode(item);
  }

  function openTopicNode(item) {
    setDirection("forward");
    setQuizMessage("");
    setHistory([...history, currentNode]);
    setCurrentNode(item);
  }

  function goBack() {
    if (history.length === 0) return;

    setDirection("back");
    setQuizMessage("");

    const previous = history[history.length - 1];

    setCurrentNode(previous);
    setHistory(history.slice(0, -1));
  }

  async function startQuizFor(node, shuffleLesson = false) {
    if (node.type === "exam" && !hasFullAccess) {
      setIsPackageModalOpen(true);
      return;
    }

    if (node.type === "lesson" && !hasFullAccess) {
      if (!node.isFree) {
        setIsPackageModalOpen(true);
        return;
      }
    }

    setIsLoadingQuiz(true);
    setQuizMessage("");

    try {
      const generatedQuiz = await generateQuiz(node, structure, shuffleLesson);

      if (generatedQuiz === null) {
        setQuizMessage("This topic has no questions yet.");
        return;
      }

      setQuiz(generatedQuiz);
    } catch (error) {
      setQuizMessage(error.message || "Nuk mund të ngarkoheshin pyetjet.");
    } finally {
      setIsLoadingQuiz(false);
    }
  }

  function startQuiz(shuffleLesson = false) {
    return startQuizFor(currentNode, shuffleLesson);
  }

  function exitQuiz() {
    setQuiz(null);
    setQuizMessage("");

    if (window.matchMedia("(max-width: 768px)").matches) {
      setCurrentNode(structure);
      setHistory([]);
      setDirection("back");
    }
  }

  const isFieldLanding = currentNode.type === "root";

  return (
    <div
      className={`home ${currentNode.type === "root" ? "atRoot fieldLandingHome" : ""} ${
        quiz !== null ? "isQuizActive" : ""
      }`}
    >
      <a className="homeBrand" href="#home" aria-label="Mentora, faqja kryesore">
        mentora<span>.</span>
      </a>
      {user && <button className="homeLogoutButton" onClick={onSignOut} type="button">Log out</button>}
      <button className="fieldSwitch" onClick={onChangeField} type="button">← Kthehu pas</button>
      {isFieldLanding && <header className="fieldStudyHeader">
        {quiz === null ? <button className="fieldStudyBack" type="button" onClick={onChangeField}>← Kthehu</button> : <span className="fieldStudyHeaderSpacer" />}
        <a className="fieldStudyBrand" href="#home" aria-label="Mentora, faqja kryesore">mentora<span>.</span></a>
        <div className="fieldStudyActions">
          <button
            className="fieldStudyThemeToggle"
            type="button"
            aria-label={`Aktivizo modalitetin ${theme === "light" ? "e errët" : "e çelët"}`}
            aria-pressed={theme === "dark"}
            onClick={onToggleTheme}
          ><span aria-hidden="true">{theme === "light" ? "\u263E" : "\u2600"}</span></button>
          {user ? (quiz === null ? <UserMenu username={username} onOpenResults={onOpenResults} onSignOut={onSignOut} /> : <span className="fieldStudyUsername">{username}</span>) : <button type="button" onClick={onSignIn}>Hyr</button>}
        </div>
      </header>}
      {!isFieldLanding && <Navigation
        currentNode={currentNode}
        history={history}
        handleClick={handleClick}
        goBack={goBack}
        direction={direction}
        isAuthenticated={Boolean(user)}
        hasFullAccess={hasFullAccess}
      />}

      {quiz === null ? (
        isFieldLanding ? <main className={`fieldStudyContent ${hasFullAccess ? "fieldStudyContent--fullAccess" : ""}`}>
          <h1>{structure.title}</h1>
          {!hasFullAccess && <p className="fieldStudySubtitle">Provoje falas para se ta blesh</p>}
          {quizMessage && <p className="quizMessage" role="status">{quizMessage}</p>}

          <section className="fieldStudySection" aria-labelledby="field-exam-title">
            <h2 id="field-exam-title">Simulo provimin</h2>
            <div className={`fieldStudyCards ${!user && trialNode ? "" : "fieldStudyCards--single"}`}>
              {!user && trialNode && <button className="fieldStudyCard fieldStudyCard--free" type="button" disabled={isLoadingQuiz} onClick={() => startQuizFor(trialNode)}>
                <strong>Provimi falas</strong>
                <span className="fieldStudyCardDetail">{trialNode.questionCount ?? 50} pyetje</span>
                <span className="fieldStudyFreeBadge">FALAS</span>
              </button>}
              {examNode && <button className={`fieldStudyCard ${hasFullAccess ? "fieldStudyCard--free" : "fieldStudyCard--locked"}`} type="button" disabled={isLoadingQuiz} onClick={() => hasFullAccess ? startQuizFor(examNode) : setIsPackageModalOpen(true)}>
                {hasFullAccess ? <>
                  <strong className="fieldStudySimulationTitle">{structure.id === "specializimi" ? "Simulimi i specializimit" : "Simulimi i provimit"}</strong>
                  <span className="fieldStudyCardDetail">{structure.id === "specializimi" ? "50 pyetje · 100 pikë nga Fondi A dhe Fondi B" : "50 pyetje nga t&#235; gjitha temat"}</span>
                  <span className="fieldStudyFreeBadge">NIS SIMULIMIN</span>
                </> : <>
                  <span className="fieldStudyLock" aria-hidden="true">&#128274;</span>
                  <strong className="fieldStudyInfinity">&#8734;</strong>
                  <span className="fieldStudyCardDetail">Provime pa limit</span>
                  <span className="fieldStudyPaidLabel">Me pages&#235;</span>
                </>}
              </button>}
            </div>
          </section>

          <section className="fieldStudySection fieldStudyTopics" aria-labelledby="field-topics-title">
            <h2 id="field-topics-title">{hasSubjectFolders ? "Zgjidh lëndën" : "Temat e provimit"}</h2>
            <div className={`fieldStudyCards ${structure.id === "pranimi" ? "fieldStudyCards--pranimi" : ""}`}>
              {hasSubjectFolders ? topicNodes.map((subject) => {
                const subjectHasFreeLesson = containsFreeLesson(subject);
                return <button className={`fieldStudyCard ${structure.id === "pranimi" || hasFullAccess ? "fieldStudyCard--free" : "fieldStudyCard--locked"}`} key={subject.id} type="button" disabled={isLoadingQuiz} onClick={() => openTopicNode(subject)}>
                  <strong>{subject.title}</strong>
                  {subject.type === "folder"
                    ? <span className="fieldStudyTopicDescription">{structure.id === "specializimi" ? "Praktiko pyetjet" : "Praktiko temat e lëndës"}</span>
                    : subjectHasFreeLesson
                      ? <span className="fieldStudyFreeBadge">KAPITULL FALAS</span>
                      : <span className="fieldStudyPaidLabel">&#128274; Me pagesë</span>}
                </button>;
              }) : (hasFullAccess ? topicNodes : freeTopic ? [freeTopic] : []).map((topic) => <button className="fieldStudyCard fieldStudyCard--free" key={topic.id} type="button" disabled={isLoadingQuiz} onClick={() => startQuizFor(topic)}>
                <strong>{topic.title}</strong>
                {hasFullAccess ? <span className="fieldStudyTopicDescription">Praktiko pyetjet e temës</span> : <span className="fieldStudyFreeBadge">FALAS</span>}
              </button>)}
              {!hasSubjectFolders && !hasFullAccess && otherTopics.length > 0 && <button className="fieldStudyCard fieldStudyCard--locked" type="button" onClick={() => setIsPackageModalOpen(true)}>
                <span className="fieldStudyLock" aria-hidden="true">&#128274;</span>
                <strong className="fieldStudyInfinity">+{otherTopics.length}</strong>
                <span className="fieldStudyCardDetail">tema të tjera</span>
                <span className="fieldStudyPaidLabel">♙ Me pagesë</span>
              </button>}
            </div>
          </section>
        </main> : <InfoPanel
          currentNode={currentNode}
          onStartQuiz={startQuiz}
          quizMessage={quizMessage}
          isLoadingQuiz={isLoadingQuiz}
        />
      ) : (
        <Quiz quiz={quiz} exitQuiz={exitQuiz} user={user} />
      )}
      {isPackageModalOpen && <PackageAccessModal topicCount={lessonNodes.length} onClose={() => setIsPackageModalOpen(false)} />}
    </div>
  );
}

export default Home;
