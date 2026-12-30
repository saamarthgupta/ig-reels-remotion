import { MAX_PHOTOS, MIN_PHOTOS } from "./photos";

export function About() {
  return (
    <article className="about">
      <header>
        <h1>About this tool</h1>
        <p>A free tool that turns your photos into a year-in-review reel, made entirely on your own device.</p>
      </header>

      <section>
        <h2>Free to use</h2>
        <p>There's nothing to pay, no account to create and no app to install. Make as many reels as you like.</p>
      </section>

      <section>
        <h2>Your photos stay private</h2>
        <p>
          We don't store your photos or any of your personal data. Your photos are never uploaded, and we can't see
          them. Everything you add is cleared when you close or refresh the page, so save your video first.
        </p>
      </section>

      <section>
        <h2>Made on your own device</h2>
        <p>
          Your phone or computer creates the video right inside your browser. Because your photos never leave your
          device, you can use this tool with confidence.
        </p>
      </section>

      <section>
        <h2>How to make your reel</h2>
        <ol>
          <li>Add {MIN_PHOTOS} to {MAX_PHOTOS} photos. Twelve, one for each month, works best.</li>
          <li>Edit the title and captions, and choose the order.</li>
          <li>Tap "Create video" and keep the page open until it's ready.</li>
          <li>Save the video and add music when you post it on Instagram.</li>
        </ol>
      </section>

      <section className="fine-print">
        <h2>Technical details</h2>
        <p>
          Like any website, our hosting provider processes basic connection details, such as your IP address, to
          deliver the page.
        </p>
      </section>

      <a className="button primary" href="#/">
        Make my reel
      </a>
    </article>
  );
}
