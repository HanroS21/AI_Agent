// Starts the dashboard. If the backend is running, the lists come from MongoDB first. If not, the sample lists in data.js are used.
(async () => {
  window.API_BASE = location.port === "3000" ? "" : "http://localhost:3000";
  window.API_ONLINE = false;
  try {
    const res = await fetch(window.API_BASE + "/api/datasets", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      window.API_ONLINE = true;                                   // the backend is up, so intervals can be saved too
      if (Object.keys(data).length) window.REMOTE_DATA = data;    // an empty database falls back to the samples
    }
  } catch (err) { /* no backend: sample data */ }

  for (const src of ["data.js", "app.js", "wfm.js", "management.js"]) {
    await new Promise((ok, fail) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = ok;
      s.onerror = () => fail(new Error("Could not load " + src));
      document.body.appendChild(s);
    });
  }
})();
