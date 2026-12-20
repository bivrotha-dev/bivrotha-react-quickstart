// region: root
import { Link, Route, Routes } from "react-router-dom";
import { App } from "./App";
import { PageViews } from "./PageViews";

export function Root() {
  return (
    <>
      <PageViews />
      <nav style={{ fontFamily: "system-ui, sans-serif", padding: 8 }}>
        <Link to="/">Home</Link> <Link to="/about">About</Link>
      </nav>
      <Routes>
        <Route path="/" element={<App />} />
        <Route path="/about" element={<h1>About</h1>} />
      </Routes>
    </>
  );
}
// endregion: root
