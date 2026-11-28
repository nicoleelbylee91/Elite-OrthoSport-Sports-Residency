# Elite OrthoSport Sports Residency

A web app for the residency program: a shared events calendar, a slides and video library, literature review, and de-identified patient exam write-ups with a feedback rubric. It runs on Firebase's free Spark plan, so there is nothing to pay for and no card on file.

## What's in it

- **Calendar.** Month and agenda views. Faculty add, edit, repeat (daily, weekly, monthly) and bulk import events from a spreadsheet. Residents can add their own events but can't bulk import. Each event can be visible to everyone, faculty only, or chosen people. Mentor days can link to the mentor chart Google Sheet. Slides, videos and articles can be attached to events.
- **Google Calendar.** Every event has an "Add to Google Calendar" button. "My account" also offers a one-time .ics download of everything you can see. These copies don't update by themselves.
- **Slides & videos.** Google Drive links (YouTube, OneDrive and Box work too), organized in folders. Each item can release on a date, a whole folder can release on a schedule, and any item can be hidden from residents.
- **Literature.** Articles with DOI and PubMed links, in folders, with the same release and hide controls.
- **Exam write-ups.** Residents submit write-ups and see only their own feedback. Faculty see all of them and score them against an editable rubric. The app warns when text looks like it contains a patient identifier.
- **People.** Faculty create logins for residents and other faculty, and turn access off after graduation.

## Privacy

Write-ups must be de-identified. Don't enter names, initials, record numbers, dates of birth, exam dates or anything else that identifies a patient. This is a teaching tool, not a medical record, and the free Firebase plan is not set up for protected health information.

## Getting started

See [docs/SETUP.md](docs/SETUP.md) to create the Firebase project, publish the app and sign in for the first time.

## Development

```
npm run install:all     # install web and test dependencies
npm run emulators       # local Auth, Firestore and Hosting (needs the Firebase CLI)
npm run dev             # app at http://localhost:5173 (set VITE_USE_EMULATORS=true in web/.env.local)
npm test                # unit tests
npm run test:rules      # security rules tests, run against the Firestore emulator
```

Who can see and change what is enforced by `firestore.rules`, not by the app's screens, and `tests/rules.test.js` checks it.
