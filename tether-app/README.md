# TETHER prototype

A phone app with two views of one story: the **Field app** (Anand, the trekker) and **Basecamp** (Lakshmi, his mother).
Everything is simulated: the clock, the check-ins, the radio and the control room. No real tracking happens.

## Try it on your phone (get the APK)

1. Make a new repository on GitHub called `tether-app`. Make it **public** so the APK link opens on your phone without signing in.
2. Open Terminal in this folder and run:

   ```
   git init
   git add .
   git commit -m "TETHER prototype"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/tether-app.git
   git push -u origin main
   ```
   (Or drag the folder into GitHub Desktop and publish it. Note: `.github` is a hidden folder on a Mac. Press Cmd+Shift+. in Finder to see it. Git and GitHub Desktop include it automatically.)
3. On GitHub, open the **Actions** tab. A run called **Build APK** starts by itself and takes about 6 to 10 minutes.
4. When it is green, open **Releases** (right side of the repo page) and download **TETHER.apk** on your phone.
5. Open the file. Android will ask you to allow installs from your browser or files app. Allow it once, then install.

If the build turns red, open the run, copy the red error text and send it over.

## How to demo it

1. Pick **Anand**. Review the plan and tap **Turn protection on**.
2. **Triple-tap the top bar** on any screen to open the **demo clock**.
   - *Jump to Lake camp deadline* makes the check-in late. You get the **Are you OK?** screen.
   - *Miss it · run to alert* runs the clock through overdue to alert.
3. **Hold the orange button** on the Trip screen for one second to open **Run mode**.
4. Go to **Me**, then **Switch to Basecamp**, and pick **Lakshmi** to see her side of the same moment.
5. Light, dark or auto theme is under **Me**.

## Edit the app

All the app files are in `www/`: `index.html`, `styles.css` and `app.js`. Push a change and GitHub builds a new APK.
To preview in a browser: run `python3 -m http.server 8080 --directory www` and open http://localhost:8080
