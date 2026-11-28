import { sendPasswordResetEmail } from "firebase/auth";
import { auth } from "../firebase.js";
import { useData } from "../data.jsx";
import { useToast, errText } from "../components/ui.jsx";
import { downloadIcs } from "./Calendar.jsx";

export default function Account() {
  const d = useData();
  const toast = useToast();
  return (
    <>
      <div className="viewhead"><div><h2>Calendar and account</h2><p>Put program events in your own calendar, and manage your password.</p></div></div>
      <div className="opts">
        <div className="opt now">
          <h3>Add events to Google Calendar</h3>
          <p>Open any event on the Calendar page and click <b>Add to Google Calendar</b>. Google opens with the event filled in, and you click Save.</p>
          <p className="small muted">Events you add this way don't update by themselves. If faculty change an event, the app shows the new details, and you can add it again.</p>
        </div>
        <div className="opt">
          <h3>Download all events</h3>
          <p>Download the events you can see as an .ics file. Google Calendar, Outlook and Apple Calendar can all import it.</p>
          <ol className="steps small">
            <li>In Google Calendar on a computer, open Settings, then <b>Import &amp; export</b>.</li>
            <li>Choose the downloaded file and click <b>Import</b>.</li>
          </ol>
          <p className="small muted">To pick up new events later, download and import again.</p>
          <div className="actions"><button className="btn" onClick={() => downloadIcs(d.events)}>Download .ics ({d.events.length} events)</button></div>
        </div>
        <div className="opt">
          <h3>Password</h3>
          <p>We'll email you a link to set a new password.</p>
          <div className="actions"><button className="btn" onClick={() => sendPasswordResetEmail(auth, auth.currentUser.email).then(() => toast("Check your email for the link."), (e) => toast(errText(e)))}>Email me a reset link</button></div>
        </div>
      </div>
    </>
  );
}
