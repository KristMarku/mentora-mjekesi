import { useEffect, useRef, useState } from "react";
import "../styles/UserMenu.css";

export default function UserMenu({ username, onOpenResults, onSignOut }) {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    function handlePointerDown(event) {
      if (!menuRef.current?.contains(event.target)) setIsOpen(false);
    }
    function handleKeyDown(event) {
      if (event.key === "Escape") setIsOpen(false);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  return (
    <div className="userMenu" ref={menuRef}>
      <button className="userMenuTrigger" type="button" aria-haspopup="menu" aria-expanded={isOpen} onClick={() => setIsOpen((open) => !open)}>
        <span className="userMenuWelcome">Mir&#235; se erdhe, </span>
        <strong>{username}</strong>
        <span className="userMenuChevron" aria-hidden="true">&#9662;</span>
      </button>
      {isOpen && (
        <div className="userMenuDropdown" role="menu">
          <button type="button" role="menuitem" onClick={() => { setIsOpen(false); onOpenResults(); }}>Rezultatet e mia</button>
          <button type="button" role="menuitem" onClick={onSignOut}>Dil</button>
        </div>
      )}
    </div>
  );
}