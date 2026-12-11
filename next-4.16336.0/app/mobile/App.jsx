import { useState, useCallback } from "react";
import Chat from "./screens/Chat.jsx";
import Code from "./screens/Code.jsx";
import Drawer from "./components/Drawer.jsx";

/* One root surface. The conversation is the app; history lives behind the
   hamburger and the Code task list is a second destination reached from the
   drawer. No tab bar — the composer is the only persistent chrome. */
const params = new URLSearchParams(typeof location === "undefined" ? "" : location.search);

/* `?screen=code` and `?drawer` exist so the surface can be rendered directly
   for pixel comparison against the device capture; normal navigation is
   unaffected because neither parameter is ever present in the app. */
export default function App() {
  const [drawerOpen, setDrawerOpen] = useState(params.has("drawer"));
  const [view, setView] = useState(params.get("screen") === "code" ? "code" : "chat");
  const [thread, setThread] = useState(null);

  const openDrawer = useCallback(() => setDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  const pickThread = useCallback((t) => {
    setThread(t);
    setView("chat");
    setDrawerOpen(false);
  }, []);

  const openCode = useCallback(() => {
    setView("code");
    setDrawerOpen(false);
  }, []);

  const newChat = useCallback(() => {
    setThread(null);
    setView("chat");
    setDrawerOpen(false);
  }, []);

  return (
    <div className="app" data-screen={view === "code" ? "code" : "chat"}>
      {view === "chat" ? (
        <Chat thread={thread} onMenu={openDrawer} />
      ) : (
        <Code onMenu={openDrawer} onOpen={pickThread} />
      )}

      <Drawer
        open={drawerOpen}
        onClose={closeDrawer}
        activeId={thread?.id}
        onPick={pickThread}
        onCode={openCode}
        onNew={newChat}
      />
    </div>
  );
}
