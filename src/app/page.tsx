import { ReviewScale } from "@/components/review-scale";
import { SignInButton } from "@/components/sign-in-button";
import "./landing.css";

export default function Home() {
  return (
    <div className="landing" id="top">
      <a className="skip" href="#review">
        Skip to the review
      </a>
      <header className="nav">
        <div className="container nav__bar">
          <a className="wordmark" href="#top">
            Falcon
          </a>
          <nav className="nav__links" aria-label="On this page">
            <a href="#review">The diff</a>
            <a href="#path">The path</a>
            <a href="#questions">Questions</a>
          </nav>
          <SignInButton />
        </div>
      </header>
      <main>
        <section className="hero">
          <div className="container hero__grid">
            <div className="hero__copy">
              <h1>
                Score the diff
                <br />
                before you merge.
              </h1>
              <p className="lead">Falcon posts the comments on GitHub.</p>
              <div className="hero__actions">
                <SignInButton />
                <p className="terms">
                  Uses your GitHub account. Reviews stay in your database.
                </p>
              </div>
            </div>
            <div className="hero__diagrams">
              <div id="path">
                <ReviewScale />
              </div>
              <figure className="review" id="review">
                <div
                  className="review__panel"
                  data-slot="review"
                  data-kind="product"
                  data-alt="A pull request review: the risk score, the changed line, and Falcon's comment"
                >
                  <div className="review__head">
                    <div>
                      <p className="review__kicker">Example pull request</p>
                      <p className="review__title">example/billing, pull 18</p>
                    </div>
                    <p className="score">
                      <span className="score__label">Risk</span>
                      72
                    </p>
                  </div>
                  <p className="review__file">src/app/api/webhooks/github/route.ts</p>
                  <div className="diff-line diff-line--minus">
                    <span className="diff-mark">removed</span>
                    <code>if (!verify(signature)) return unauthorized()</code>
                  </div>
                  <div className="diff-line diff-line--plus">
                    <span className="diff-mark">added</span>
                    <code>return handler(payload)</code>
                  </div>
                  <div className="review__note">
                    <p className="note__who">Falcon</p>
                    <p className="note__body">
                      This route now accepts any payload. Restore the signature
                      check before the handler runs.
                    </p>
                  </div>
                </div>
                <figcaption>Example review, not a live pull request.</figcaption>
              </figure>
            </div>
          </div>
        </section>

        <section className="questions" id="questions" aria-labelledby="questions-title">
          <div className="container questions__grid">
            <h2 id="questions-title">Before you connect a repo</h2>
            <div className="q-list">
              <div>
                <h3>Where do comments go?</h3>
                <p>On the diff in Falcon, and on the pull request.</p>
              </div>
              <div>
                <h3>When does a review start?</h3>
                <p>When a pull request is opened or updated.</p>
              </div>
              <div>
                <h3>Can it check a whole repository?</h3>
                <p>
                  Yes. Connect a repository and Falcon scans its code,
                  dependencies and secrets, then lists each issue with a level.
                </p>
              </div>
              <div>
                <h3>Do I have to wait for a scan?</h3>
                <p>No. It runs in the background. Close the page and come back.</p>
              </div>
              <div>
                <h3>Where do reviews live?</h3>
                <p>In your Postgres database, then on GitHub.</p>
              </div>
            </div>
          </div>
        </section>
      </main>
      <footer className="footer">
        <div className="container footer__grid">
          <div>
            <p className="footer__mark">Falcon</p>
            <p>AI pull request reviews and security scans for GitHub.</p>
          </div>
          <nav aria-label="Footer">
            <a href="#review">The diff</a>
            <a href="#path">The path</a>
            <a href="#questions">Questions</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
