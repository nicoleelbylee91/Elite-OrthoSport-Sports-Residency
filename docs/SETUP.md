# Setting up the app

This takes about 20 minutes. You need a Google account, and a computer with [Node.js](https://nodejs.org) 20 or newer.

## 1. Create the Firebase project

1. Go to the [Firebase console](https://console.firebase.google.com) and click **Create a project**. Name it something like `elite-orthosport-residency`. Google Analytics isn't needed.
2. The project starts on the free **Spark** plan. Leave it there. You don't need to add a card.
3. In **Build > Authentication**, click **Get started**, choose **Email/Password**, turn it on and save.
4. In **Build > Firestore Database**, click **Create database**. Pick a location near you (for example `us-central1`) and start in **production mode**. The app's own rules replace the defaults when you publish.
5. In **Project settings > General > Your apps**, click the web icon (`</>`), give it a name and register it. Firebase Hosting doesn't need to be ticked here. Keep the page with the `firebaseConfig` values open.

## 2. Connect the code to the project

```
git clone https://github.com/nicoleelbylee91/Elite-OrthoSport-Sports-Residency.git
cd Elite-OrthoSport-Sports-Residency
npm run install:all
npm install -g firebase-tools
firebase login
cp .firebaserc.example .firebaserc        # then put your project ID in it
cp web/.env.example web/.env.local        # then fill in the values from step 1.5
```

In `web/.env.local`, copy `apiKey`, `authDomain`, `projectId` and `appId` from the Firebase config. Leave `VITE_USE_EMULATORS=false`. These values aren't secret, since every browser that opens the app receives them. The security rules are what protect the data.

## 3. Publish

```
npm run deploy
```

This builds the app and publishes it with its security rules and database indexes. When it finishes it prints the address, such as `https://elite-orthosport-residency.web.app`. Run the same command again after any change.

New database indexes can take a few minutes to build after the first deploy. Until they're ready, residents may see empty lists.

## 4. Sign in for the first time

1. In the Firebase console, open **Authentication > Users** and click **Add user**. Enter the program director's email and a temporary password.
2. Open the app's address and sign in with that email and password.
3. The app says the account isn't part of the program yet. Click **Set up program as faculty**. This only works once, for the very first person.
4. Change the temporary password from **My account > Email me a reset link**.

## 5. Add people

On the **People** page, click **Add a person**, fill in their name, email, role and PGY year, and click **Create login**. They get an email with a link to choose a password. The email comes from `noreply@<your-project>.firebaseapp.com`, so ask people to check their spam folder.

To change what the email says, edit the template in **Authentication > Templates > Password reset**.

If a person already has a login but isn't on the list, for example because they made one themselves, they'll see **Ask faculty for access** when they sign in. Their request appears on the People page, and you tick **Can sign in** to let them in.

After graduation, open the person, untick **Can sign in** and save. Their login stays, but they can't see anything.

## 6. Link slides and videos from Google Drive

In Google Drive, right-click the file, choose **Share**, and set **General access** so residents can open it, either "Anyone with the link" or your organization's domain. Click **Copy link** and paste it into **Add slides or video**. The mentor chart Google Sheet works the same way on a mentor day event.

Hiding an item in the app hides it from the app's lists. It doesn't change who can open the Drive link, so share sensitive files only with the residents' Google accounts.

## Free plan limits

The free Spark plan includes 50,000 database reads and 20,000 writes per day, 1 GB of stored data and 10 GB of hosting transfer per month. A program of this size uses a small fraction of that. If a limit is ever reached, the app stops loading new data until the next day, and nothing is charged.

## Things the free plan doesn't do

- **Live Google Calendar sync.** Events are added one at a time with the Google button, or all at once with the .ics download. Changes made in the app afterward don't flow into Google Calendar.
- **File uploads.** Slides and videos are links, usually to Google Drive.
- **Deleting a login.** Turning off "Can sign in" blocks all access. To remove a login completely, delete it in **Authentication > Users** in the Firebase console.

The app has no sign-up form, but Firebase lets anyone who knows the project create a login. A login on its own sees nothing until faculty turn on its access.
