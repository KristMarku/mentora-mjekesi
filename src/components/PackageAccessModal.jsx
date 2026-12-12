import "../styles/PackageAccessModal.css";

export default function PackageAccessModal({ topicCount, onClose }) {
  return (
    <div className="packageModalOverlay" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="packageModal" role="dialog" aria-modal="true" aria-labelledby="packageModalTitle">
        <span className="packageModalHandle" aria-hidden="true" />
        <h2 id="packageModalTitle">Kjo p&#235;rfshihet n&#235; paket&#235;n e plot&#235;</h2>
        <ul className="packageModalFeatures">
          <li><span aria-hidden="true">&#10003;</span> Provime pa limit</li>
          <li><span aria-hidden="true">&#10003;</span> T&#235; {topicCount} temat e provimit</li>
          <li><span aria-hidden="true">&#10003;</span> Shpjegim p&#235;r &#231;do pyetje</li>
        </ul>
        <div className="packageModalPrice">
          <strong>Paketa e plotë</strong>
          <span>Kontakto për çmimin dhe aksesin.</span>
        </div>
        <a className="packageModalCta" href="https://ig.me/m/mentora.edu.al.2">
          Dua t&#235; blej paket&#235;n e plot&#235;
        </a>
        <button className="packageModalClose" type="button" onClick={onClose}>Mbyll</button>
      </section>
    </div>
  );
}
