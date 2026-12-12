import "../styles/Navigation.css";
import { motion, AnimatePresence } from "framer-motion";

function Navigation({ currentNode, history, handleClick, goBack, direction, isAuthenticated, hasFullAccess }) {
  return (
    <div className="navigation">
      {history.length > 0 && (
        <button className="backButton" onClick={goBack}>
          ← Back
        </button>
      )}

      <AnimatePresence mode="wait">
        <motion.div
          className="navList"
          key={currentNode.id}
          initial={{
            x: direction === "forward" ? 250 : -250,
            opacity: 0,
          }}
          animate={{
            x: 0,
            opacity: 1,
          }}
          exit={{
            x: direction === "forward" ? -250 : 250,
            opacity: 0,
          }}
          transition={{
            duration: 0.25,
          }}
        >
          {[...(currentNode.children ?? [])]
            .sort((left, right) => ({ trial: 0, folder: 1, exam: 2 }[left.type] ?? 3) - ({ trial: 0, folder: 1, exam: 2 }[right.type] ?? 3))
            .map((item) => {
            const isLocked =
              (item.type === "exam" && !hasFullAccess) ||
              (item.type === "lesson" && (!item.isFree && (!isAuthenticated || !hasFullAccess)));

            return (
            <button
              key={item.id}
              className={`navButton ${item.type === "lesson" ? "topicButton" : ""} ${isLocked ? "lockedButton" : ""}`}
              onClick={() => handleClick(item)}
            >
              <span>{item.title || (item.type === "exam" ? "Kuizi Final" : item.type === "trial" ? "Kuizi Trial · 50 pyetje" : "")}</span>
              {isLocked && <span className="lockMark" aria-label="Kërkon akses">🔒</span>}
            </button>
            );
          })}
        </motion.div>
      </AnimatePresence>
      {currentNode.type === "root" && (
        <button className="homePackageButton" type="button">
          KËRKO PAKETËN E PLOTË
        </button>
      )}
    </div>
  );
}

export default Navigation;
