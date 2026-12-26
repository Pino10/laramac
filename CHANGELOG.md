# Change log

What changed in each version of Laramac, newest first. The **Upkeep, Updates** page in the app shows the same notes, taken from each [release](https://github.com/Pino10/laramac/releases). Older entries describe the app as it was then: the [README](README.md) describes it as it is now.

## 1.20.1 (26 December 2026)

- Full and Omega web scans now read a site's own API description (OpenAPI or Swagger), ask every address in it that only reads, and report what a stranger gets back.
- The same exposed file is no longer counted several times when the published list (Nuclei) finds it too.

## 1.20.0 (26 December 2026)

**Findings you can act on**
- Every web scan and domain check finding now says what was sent, which names came back (never their values), what somebody can do with it, the steps to repeat it, how to fix it and how to check it is fixed. The report says the same.

**The web scan tests more like a person**
- Full and Omega scans open pages in a real, hidden browser, follow the links that scripts draw, and put a harmless marker in the address. If the marker runs, that is proof. The window can only read.
- It tries the names people often leave open, such as old backups and admin pages.
- It tries the same harmless marker written in other ways, to get past filters that only know the plain one.

**More help from AI and skills**
- OpenCode can be picked as the AI, with all of its tools switched off. Laramac checks that before every question.
- Two review methods ship with Laramac: a full code review with evidence, and a retest of a new version.
- A new optional skill set: Mayan's web security audit.

## 1.19.1 (26 December 2026)

- The Omega web scan now reports addresses that hand out passwords, account numbers or balances, and no longer mistakes the examples in an API description for real data.
- Signing in for a web scan and "Record a visit" now follow links and forms. Laramac's own safety guard was blocking them.
- No more blank window while an update restarts: the window closes at once, and Laramac restarts within 20 seconds.

## 1.19.0 (26 December 2026)

**Web scan: a new Omega level**
- An AI works out what your site is for and plans attack scenarios. Laramac tests each one itself and keeps only what the answer shows.
- "Record a visit": use your site in a window and Laramac learns which calls it makes. Names only, never what you type.
- Possible attack paths, built only from things that were found.
- Ideas that would change data are listed for you to try on a copy. They are never sent.
- Each level now says how long it is likely to take.
- jsluice now reads your site's scripts, to find hidden addresses and keys.

**Code review**
- Past reviews have their own tab.

**Looks**
- Grey text is brighter and easier to read.

### Easier to use

- Code review uses your saved Azure DevOps connection, so you no longer paste the token again. It is only ever sent to repositories of your own organization.
- A repository list that fails now says why, with Try again, instead of loading forever.
- Start review stays in reach at the bottom while you set up a review.
- Packages have one home: Project packages. The site page and Code review open it, and it gained "Check everything" and "Update all the safe ones".
- Count cards that only say zero are gone, pop-ups have a clearer edge, and the first run says plainly that Apache needs Homebrew.

## 1.18.0 (26 December 2026)

**Servers**
- Every finding and program now says why it matters, where it comes from, and shows its CVE links.
- A "Fix it" button: it shows the exact command, asks you, runs it, and shows what the server answered. Your sudo password is used once and not kept.

**Network**
- Scan several addresses or ranges at once.
- "Sign in and look inside": type up to 4 accounts, and Laramac checks every machine it can get into.

**Domain check and web scan**
- Goes into the folders your site really uses, and looks for forgotten copies of real files.
- Notices redirect loops, long chains and drops from https to http.
- Ready-made GitHub searches for secrets people may have published about your domain.

**Code review**
- Also looks for passwords and keys in old Git commits.

**Looks**
- Pop-up windows now follow your theme.

## 1.17.0 (26 December 2026)

- API client: a security test for a whole collection (also one imported from Postman). It checks sign-in, made-up tokens, a second account, address lists that can be fooled, exposed files and settings. Run it outside and inside your network and compare. Nothing that could change data is sent. PDF and Word report.
- Code review and Omega: choose "Opus where it counts", Sonnet, or Opus for everything.
- Web scan: also finds folders that list their files and data addresses other websites may read.
- Server scan without an AI now sums up the state, what to do first and what belongs together.
- "Do these first" on scan results, and the same easy report buttons everywhere.
- Services has a new live picture. Tidier empty pages for Sites and the API client, a livelier Laramac Code page, gentle animations, and a cleaner Git page.

## 1.16.1 (26 December 2026)

- An Omega review that is running when you update Laramac now carries on by itself after the restart.
- A paused review is shown as soon as you open Code review, and Laramac tells you one is waiting when it starts.

## 1.16.0 (25 December 2026)

**Databases and services**
- Click a database or service to see which versions are on this Mac, how much space each takes, and which one runs. Switch to another or remove it there.

**Network scan**
- Finds Windows file sharing that still speaks SMB1 or does not require signed messages.
- Finds Remote Desktop without Network Level Authentication.
- Finds websites that hand out their .env file or .git folder. No value from them is kept.

**Server security scan (Linux)**
- Finds these even without an AI: another account with root rights, odd programs that run as root, site files anyone can change, updates that do not install by themselves, databases Docker opens past the firewall, and password guessing.

**Updates**
- "Check now" asks GitHub straight away.

## 1.15.0 (25 December 2026)

**Servers**
- Files, Health and the scans now share one sign-in per server, so a server no longer times out "waiting for handshake" when several tabs are open.
- Every tab says what it is for, and Check-up and Security show what they look at on Linux and on Windows.

**Web scan**
- Quick look and Thorough say what they check, their limits and how long they take.
- Import from Burp Suite (saved items), a HAR file or a list: the scan looks at the pages you already browsed.
- Pause a running scan and continue it. Laramac has to stay open meanwhile.

**Domain check**
- Says when a server still accepts old encryption (TLS 1.0 or 1.1).

**Looks**
- The collapsed sidebar is tidy again.
- Past checks, scans and reviews are grouped into clear cards.
- Notifications and menus are solid and easy to read.

## 1.14.1 (25 December 2026)

- Fixed: MySQL (and other services) could keep running unseen after being stopped and started quickly. Laramac then said "stopped" and the next start failed with "stopped unexpectedly".
- A start now waits for the stop before it, and two starts at once make one.
- If an earlier copy of a service was left running, Laramac stops it before starting a new one.
- If another program is using the port, Laramac says so instead of saying the service started.

## 1.14.0 (25 December 2026): solutions that are proven, sharper attacks, and your whole network

**Omega**
- **Tested solutions.** For each proven problem, Omega writes the fix on its private copy, runs the same attack again, tries other ways round it, and checks that ordinary use still works. You get it in the report and as a patch file for the developers. Laramac never changes your code and never pushes anything.
- Laramac decides what counts as tested: the patch must fit, the attack must be the very same one, and its new output must be there. Anything less says “Proposed”.
- **A second round of attacks:** every page as every role, records of other people, hidden fields, steps out of order, two at once, odd values, files, sessions, and small problems put together into a big one.
- **Who can open what:** a table in the report, from really asking as each role.

**Web scan and domain check**
- **Reads the site’s own scripts** and tries the addresses nobody links to.
- **Closed pages under another spelling, records you can count through, values a careless database query, template or file reader reacts to,** and old JavaScript libraries with known problems. Each find is shown twice, next to a control that must fail.
- **The AI goes in rounds:** it suggests pages, sees what they answer, and goes on from there.
- **Forgotten copies.** Names are made from the names a domain already uses, so shop leads to shop-uat and staging-shop. Laramac recognises a copy of a site, compares the two, and says what is closed on the real one and open on the copy.
- **Open storage** (Amazon, Azure, Google, DigitalOcean, Firebase) that the site itself uses.

**Network scan (Servers and network)**
- Finds every machine on your network, what it is and what it runs, or looks at one virtual server on the internet. Databases, screens and Docker without a password, old encryption, and programs with known problems.
- It guesses no passwords and changes nothing. **Sign in to scan it fully** adds a machine as a server, and **Web scan** tests its website.
- The next scan says what is new and what is gone. Report in PDF or Word.
- **Look again every week** on any server: you hear about it only when something serious is new.

**Databases and backups**
- **Nightly backups are on from the start.** Turn them off on the Health page.
- **Do your backups really come back?** Laramac opens each newest one beside the real site, loads its database under another name, and compares.
- **PostgreSQL and MongoDB** databases are listed, with a check-up. PostgreSQL also answers questions in plain words.

**A clearer Laramac**
- The sidebar follows what you do: Build, Run, Security. Web scan and Domain check have their own place.
- Updates, health, backups and packages are one place: **Upkeep**.
- Laramac Code shows how many findings each site still has open.

## 1.13.0 (25 December 2026): nothing gets lost halfway

**Omega can be interrupted**
- **It pauses instead of ending early.** A weekly limit, no internet, a signed-out Claude, closing Laramac or updating it: the review waits, and **Carry on** goes on in the same conversation. Nothing that was done is done again.
- **Report as it is**, when you do not want to wait. It says which step is missing.
- **Retest** on each past Omega review picks the project and the earlier results for you.
- The private copy of a paused review is kept for two weeks, or until you throw it away. Keys are never saved with it.

**Updates bring everything back**
- After an update, the services and dev servers that were running start again. In Settings you can have that every time you open Laramac.
- Laramac does not restart in the middle of a scan or an install.

**Clearer**
- White icons on white squares can be seen again (Git, AI tools, Laramac Code).
- Overview shows PHP as installed when it is stopped, says "No visits" and "Off" in words, and its cards open the right pages.
- Health opens without waiting for the internet.
- A server's page has one **More** button instead of four.
- **Add DeepSeek** is on the quick review too.
- Laramac no longer mentions MacSec: it needs no other app.

## 1.12.0 (25 December 2026): every AI you have, server security scans, and a deeper domain check

**Remote servers: a security scan (new Security tab)**
- **Finds what is unsafe and writes it up.** Every installed program on Ubuntu, Debian, AlmaLinux, Rocky and Alpine against the published problems, with the ones used in real attacks marked. The packages of the sites and apps on it. Settings, accounts, firewall and updates. And it knocks from your Mac to see which ports really answer from outside.
- **An AI reads all of it and looks for more.** Claude, DeepSeek or any model you have. It gets the facts with passwords and keys taken out, and no way into the server. What it says counts as confirmed only when the fact it quotes is really there, and a second look tries to prove it wrong.
- **Scan again after fixing.** Laramac says what is fixed, what is still there, what is new and what came back.
- **A report** in PDF or Word, with the evidence, the command, how to check it and how to undo it. Windows servers work too, without the list per program.

**Domain check goes deep again**
- **Fuzzing is back**, with words made from the site itself. A page that says yes to everything no longer counts as a find.
- **Go into each site:** hidden pages and folders, leftover files, API documents, addresses that answer strangers (only the names of the fields are kept), hidden parameters, certificates, old TLS and who runs the network. It slows down when a site struggles.
- **Site by site** in the app and in the report.

**Any AI, everywhere**
- One choice of AI on the domain check, web scan, server scan, databases and Omega. **Add DeepSeek** takes one key, once.
- Omega also runs on any server that speaks the format Claude Code uses, such as LM Studio or Ollama. Laramac checks which ones do.
- **Omega waits for your Claude limit.** When it runs out, Omega says when it carries on, and goes on in the same conversation. Before, the second reviewer was cut off and nothing counted as proven.

**Databases**
- **Newer versions are on the Databases page**, with the button to update, the safe move to the next MySQL line, and the way back.
- **Check-up for each database:** missing keys and indexes, old formats, numbers about to run out, passwords kept too short. You get the SQL.
- **Ask in plain words.** The AI sees table and column names, never your rows. Laramac runs its query read-only.

**Services**
- Open any service to see its memory, processor use, how long it runs and the end of its log, and to restart it.

## 1.11.0 (25 December 2026): Omega remembers, and the web scan signs in

**Omega and code reviews**
- **Omega remembers each project.** On the next review it runs every old test again, reads what the developers changed first, tries what it could not test last time, and says what is fixed, what is not and what came back. No earlier finding can quietly disappear.
- **Review a zip from anywhere.** Drop one zip, or several that belong together, such as an API and its front end. For a newer version, pick the earlier review and Omega checks the fixes.
- **Better instructions for other models.** DeepSeek or your own model reads in three focused passes with examples and a fixed order of work, and Claude can be the second reviewer. The proof rules are the same for everybody.
- **Quick review has a second look.** A fresh reviewer tries to prove each finding wrong and looks for what was missed. The Deep audit is gone: it only read, and Omega does more. Your old deep audits stay in Past reviews.

**Web scan, new from the ground up**
- **As a stranger, person A and person B.** You sign in yourself in a separate window. Laramac then checks who can open whose pages, and shows a table of it.
- **More that it can prove.** Text from the address printed as it is, values that reach the database unchecked, links that send people anywhere, sites that believe a visitor about their own address, public files, weak sign-in cookies.
- **Claude as a curious tester.** It suggests pages to try. It never sees page text or sign-ins, and Laramac opens and judges each one.
- **A report to hand over**, as PDF or Word. It only opens pages: no forms, no deleting, no signing out.

**Remote servers**
- **Ask Claude what to change.** In the Check-up tab: a list by urgency, with the command, how to check it and how to undo it. Claude gets no way in, and nothing is installed on the server.
- **Windows servers have a check-up too:** updates, firewall, Remote Desktop, SMB1, Defender, administrators, disks, certificates and more.

**The rest**
- **Laramac Code brings the tools each project needs:** PHP, Laravel, JavaScript, Vue, Python, Go, Rust, Java, C# or Docker. You can take any of them out. Omega’s findings appear on the lines they are about.
- **Git opens on what you are working on**, with what is not pushed yet.
- **Health and Overview now agree**, and the map shows a site as stopped when its own server is.

## 1.10.0 (25 December 2026): Laramac stands on its own

- **Its own code scanners.** Code reviews and Omega no longer borrow anything from MacSec. The first time, Laramac downloads three free scanners and checks each file's fingerprint: Opengrep (risky patterns, following data from one file to another), Betterleaks (passwords and keys, from the author of Gitleaks) and OSV-Scanner (packages with published problems). They only read, and Betterleaks never tries a key it finds.
- **Omega checks your packages.** Its safe area has no internet, so this check could not run there. Laramac now does it before the review, and the report has a table with the version to update to.
- **Omega says how each problem was found.** By the reviewers themselves, or because a scanner pointed at it.
- **Domain check is back (Code review, Domain check).** It maps what a stranger can learn about a domain: forgotten subdomains and test sites, what each one runs, old pages, and what the JavaScript and public files give away. Its button had disappeared in 0.25. New in it: whether strangers can send e-mail in your name (SPF, DMARC, MTA-STS), how the pages and cookies protect visitors, and whether plain http still answers.
- **A report you can hand over.** The domain check saves a PDF or Word report with the evidence, the attacker’s view, the risk, how to repeat it and how to fix it for every finding. It says plainly that nothing was exploited.
- **Every page opens at its top.** It used to stay where the page before was scrolled to.

## 1.9.0 (25 December 2026): the Christmas edition

- **Omega review (Code review, Omega review).** The most careful review Laramac has. It copies your project, swaps your real passwords and keys for made-up ones, reads everything, runs the copy with made-up data and attacks it. Then a second, separate reviewer gets a fresh copy, repeats every test and tries to prove the first one wrong. Laramac itself checks the evidence: a finding is only called Proven when both runs left output. You get a report and a fix guide (PDF or Word) and a test pack you can run again.
  - Reviewed by Claude, or by DeepSeek if you choose it. Claude is the default.
  - Retest: run it again later and it says what is fixed, partly fixed or still open. Fixed needs a test that shows it.
  - Commands run in macOS's sandbox: they can write only in the copy, cannot read the rest of your home folder and cannot reach the internet. They can reach programs on this Mac's own address, and are told to leave yours alone. Needs Claude Code 2.1.341 or newer.
- **Apply a patch safely (Project packages).** Drop a patch zip. Before anything changes, Laramac shows what it would replace and warns when it would put a package back to an older version, replace your settings, undo your own changes, or bring PHP that does not parse. A snapshot is saved first, and one button puts everything back.
- **Try it first.** Any package update can be tried on a private copy. Laramac looks for code of yours that uses something the new version no longer has, opens the home page and runs the build. Keep it, or throw the copy away.
- **Plain warnings.** Every newer package now says Safe, Probably fine or, for example, Might break your PDFs, worked out from where your own files use it.
- **Faster updates.** Updates that do not depend on each other now run side by side, and a new Laramac is downloaded and checked ahead of time, so installing it only takes the restart.
- **The right Claude model for each job.** Standard reviews use Sonnet and Omega uses Opus, always the newest your account has. You can choose one for everything on the review page.
- **Remote servers: three new tabs.** Check-up looks at updates, certificates, open ports, disk space, sign-in settings and debug mode, and gives the command for each fix (it only reads). Tunnels open a database that is only reachable inside the server. Compare shows which files differ between your Mac and the server, without copying anything.
- **API client.** How fast is it (typical and slowest times), Is it safe (does it answer without signing in, private fields, open to other websites), what changed since the last answer, tests written from a real answer, and documentation for a whole collection.
- **Free LLM API is gone.** It was slow and often failed. Laramac removes its claudefree command, its saved server and its own copy of the key. The Free LLM API app itself is not touched.
- **Fixed:** the rows on the Health page were stacked instead of side by side.

## 1.8.0 (22 December 2026)

- **Project packages (new page).** Every project's PHP and JavaScript packages in one place: the version installed, the newest one, and any published security warning, with a link to read about it.
- **Move to a newer major version from Laramac.** Press Move next to a package. Laramac asks first, saves a snapshot, then updates it. Some code may need changes, so try your project afterwards.
- **From a failed update straight to the fix.** Updates and its problem list now have a "See packages" button for each project.
- **Safer checks.** Looking for newer Composer versions no longer loads a project's Composer plugins.
- **Fixed:** moving a development-only package to a new version keeps it development-only.

## 1.7.1 (22 December 2026)

- **Better help when Composer blocks a package for a security problem.** The message now names the real package and the range your composer.json asked for (it used to show an example that did not match), lists the advisory IDs, and gives both ways forward: move to a newer major version, or accept that one advisory with a written reason under `config.policy.advisories.ignore-id` when you have checked it cannot be reached in your code. It tells you not to turn security blocking off for everything.

## 1.7.0 (22 December 2026)

- **Health and backups (new page).** One look at your whole setup: disk space, services, updates, problems and backups. Each row that needs care has a button.
- **Nightly backups.** Turn them on and every site's files and database are saved each night at the hour you pick. A Mac that was asleep catches up when it wakes. Laramac keeps the last 3, 7, 14 or 30 of each site and never removes a backup you made yourself. A list on the same page lets you go back to any of them.
- **A safety copy before database updates.** Updating MySQL or MariaDB first saves every site that uses a database. A Go back button on Updates puts them back as they were.
- **Move to the next MySQL line (8.4 to 9.7) with a way back.** Saves every database to a backup folder, installs the new line beside the old one, loads your databases in and switches. The old data is never changed, and if the new line fails Laramac switches back by itself. Go back to 8.4 any time from the Health page.
- **Fixed: MySQL 9.x would not start.** Laramac wrote a setting that MySQL removed in 9.0. It is now only written for 8.4.
- **Each site page shows what it runs on** (PHP, Node.js, packages) with one button to update all of it.

## 1.6.0 (22 December 2026)

- **An error log for everything that fails.** Failed updates and failed installs (Node.js, Composer, PHP and the rest) are now kept in a Problems list on the Updates page, with the time, what Laramac was doing and the reason in plain words. Open the arrow for the full message. Passwords and tokens are blanked, and nothing leaves your Mac. The file is `~/.laramac/logs/laramac-errors.log`.
- **Retry.** Every failed update has a Retry button, and a Retry all button when more than one failed. It runs the same update again.
- **More plain reasons.** No internet or VPN trouble, a full disk, a locked file, a download that did not match its checksum, and a download address that no longer has the version are now explained in a sentence.
- **Fixed: black, unreadable notifications.** On a light look the pop-up notices had a dark surface with dark words. The surface and the words now always match the look you chose.
- **MySQL 9.7 notice.** When the next long-term MySQL line is out, Updates tells you. Laramac still keeps you on your line and never moves your data by itself.

## 1.5.1 (9 December 2026)

- **Fixed: a site update failing with "The .git directory is missing".** Composer had installed a package from source and the .git folder was gone, so it could not update in place. Laramac now rebuilds the vendor folder from composer.lock and tries once more, and it asks Composer for normal downloads from now on.

## 1.5.0 (8 December 2026)

- **Failed updates now say why.** A failed Composer update used to be cut off before the reason. Laramac now explains it in plain words and keeps the full message. The common case: Composer refuses packages with known security problems (PHPMailer 6 right now), and the fix is to allow the newer major version in composer.json.
- **PHP update banner on Overview** when a PHP you use has a newer patch release, with an Update PHP button.
- **Site notes:** a Notes tab on every site page, saved as you type. They stay on this Mac in the settings file, so do not keep passwords there.
- **Fix all** in the Doctor when more than one problem has a fix.
- Backups already exist as Snapshots (files and database together): site menu, then Snapshots.

## 1.4.4 (8 December 2026)

- **Fixed: the ... menu on a site was hidden.** The speed-up in 1.4.3 clipped the menu inside its card or row. It is gone, and the menu now sits above the sites after it and has a solid background, so a bright site preview can never show through the text.
- A Terminal button on the site page too, next to Folder.

## 1.4.3 (8 December 2026)

- **Open Terminal in a site's folder.** A new Terminal button on every site (list, gallery and the ... menu) opens Terminal right in that folder, with that site's own PHP, Node and Composer ready. Run `composer require phpmailer/phpmailer` and it installs for the right PHP.
- **Click a site to see it.** In the gallery, the picture and the name now open the site's page. The Open button still opens the live site in your browser.
- **Built for many sites.** Sort by name, running first or kind; a "3 of 40" count while you filter; cards and rows are only drawn when scrolled near, so long lists stay fast.
- The AI button now has a sparkle icon, so it is not confused with Terminal. Gallery previews are grey in Hound.

## 1.4.2 (7 December 2026)

- **Hound sidebar is flat:** it now runs the full height of the window with one thin line on its right edge, instead of a rounded floating card. Buttons and cards keep their small rounded corners.

## 1.4.1 (7 December 2026)

- **Laramac Code now has the same three looks as Laramac:** **Hound** (the default: black, white and grey in the Outfit typeface, hairlines, a white underline on the active tab, red for errors and green for done), **Spectrum** (flat dark panels, a wide AI panel, blue to violet accents) and **Ion** (floating glass cards over deep space). Spectrum and Ion are dark only.
- If you used another Code look, Orbit becomes Spectrum, Aurora becomes Ion and the rest become Hound.

## 1.4.0 (7 December 2026)

- **PHP updates work again.** The daily PHP build failed on the brand-new 8.6 line, and it was the only line being built, so 8.5 and 8.4 never got their newest fixes. Laramac now builds the newest line and the two before it, so one broken new release can no longer block updates. The app also stops offering a new PHP line until it has a build you can install.
- **The web server map is back** on Overview and Sites: your sites, the web server and the lines between them.
- **Looks:** only three remain. **Hound** is the new default: black, white and grey in the Outfit typeface, with red for problems and green for done. It is inspired by the calm style of strikehound.ai, an original take and not a copy. **Spectrum** and **Ion** stay, as dark looks only. Everyone moves to Hound unless they were on Spectrum or Ion.

## 1.3.1 (29 November 2026)

- **Studio is the default look again.** The Graphite and Spectrum looks are still in Settings, Look, but nothing switches to them on its own. Spectrum no longer uses pink or purple: it follows your accent colour only.

## 1.3.0 (26 November 2026)

- **Sites opens as cards.** Each site is a big colourful card with its first letter, address, type and quick actions. The List view is one click away and your choice is remembered. A site with a preview picture shows it instead of the colour.
- **First-run plan** (Set up your stack) is a set of numbered cards instead of one long list, so the page is no longer mostly empty.

## 1.2.1 (26 November 2026)

- **Laramac has its own look: Spectrum.** Deep indigo, bold gradients from your accent colour, big rounded cards and a glowing current page, so it no longer looks like MacSec. It is the default once; Settings, Look switches to Graphite (flat and plain) or any older look. Light mode follows the same style.

## 1.2.0 (26 November 2026)

- **A new look: Graphite.** Flat graphite surfaces, thin borders, a quiet sidebar with an accent bar on the page you are on, and small solid buttons. It matches MacSec, works in light and dark, and uses your accent colour. It is the default for everyone once; Settings, Look switches back to Studio, Prism, Ion, Aurora, Smoked or Frosted, which are unchanged.

## 1.1.6 (26 November 2026)

- **Claude desktop no longer times out on Laramac.** The small script the Claude app starts only answered an error in one exact case. If Laramac was closed, or the saved token no longer matched, the Claude app got no answer and waited until it said "Request timed out". The script now always answers, and says plainly what is wrong (Laramac is not running, or the token was refused). Laramac also refreshes the script when it opens, so you do not need to connect again.

## 1.1.5 (23 November 2026)

- **DeepSeek shows up as a reviewer.** Once the DeepSeek servers and your key are saved, "Claude Code on DeepSeek" and "DeepSeek (API)" appear in the reviewer lists of code review, the deep audit and recon. One click picks the server and the model too, so nothing else has to be set first. Code sent to DeepSeek is said so in the description.

## 1.1.4 (22 November 2026)

- **DeepSeek for Claude Code.** A new ready-made server, "DeepSeek for Claude Code", uses your DeepSeek key in the format Claude Code speaks. Add it in Model servers, pick its model in the Assistant, then choose the reviewer "Claude Code on your own model". The key stays in the Keychain and goes to Claude Code only for that run. The existing "DeepSeek" server still works for the reviewer "Your model" (the API).
- Reviews and recon that run on an online model now say that the code is sent to that provider.
- Not tried against a live DeepSeek account here. The model names (deepseek-v4-pro, deepseek-v4-flash) come from DeepSeek's documentation.

## 1.1.3 (21 November 2026)

- **Remove a site.** The menu on every site has a new Remove site option. Laramac stops the site, moves its folder to the Trash so you can put it back, and tells you plainly that anything the app saved inside that folder goes with it. Your languages and packages stay.
- **Your apps on the Services page.** Python, Node.js and other apps that run their own server now show at the top of Services, with their port, whether they are running and a switch to start or stop them.

## 1.1.2 (21 November 2026)

Python apps now go from "not found" to running in one click.

- **A clear "set it up" banner.** A project that comes with a `laramac.yml` now shows a banner at the top of Sites, not only a small tag.
- **It starts the app for you.** After you press Set it up, Laramac installs what the project needs and starts its dev server, so the site opens without another step.
- **Python apps are recognised.** A folder of Python scripts, such as Invariant, is now labelled Python instead of Static. Websites with a home page and a helper script stay static.
- **Python setup tells you when it fails.** If Laramac cannot add its own Python after an update, you now get a notice, and it works around a changed uv option.

## 1.1.1 (21 November 2026)

Python projects now work properly in Laramac.

- **Laramac's own Python for your projects.** A project's setup such as `python3 -m venv .venv` and `pip install` used to run with the old Python that comes with macOS, or ask you to install developer tools first. Laramac now puts its own `python`, `python3` and `pip` first, so Python projects set up the same way on every Mac.
- **Python stays inside Laramac.** It is kept in Laramac's own folder, not in your home folder. If you already had Python from the Languages page, Laramac adds the missing pieces once in the background.
- **Languages in Packages.** The Packages page now lists Python, Node.js, Bun, uv, Go, .NET and Rust, with their size and a way to remove each one.

## 1.1.0 (17 November 2026)

Remote servers, rebuilt: faster and safer file copying, a real terminal, and help from Claude when you ask for it.

### Copying files
- **A progress bar at the bottom** whenever something is copying: percent, files, size, speed and time left, with Pause, Resume and Stop.
- Several files copy at once, and a failed copy tries again by itself. Settings lets you pick how many at once and a top speed.
- Copies are safe: a half-finished file never replaces a good one, and Stop cleans up after itself.
- Uploading again skips files that have not changed. Folders skip junk like node_modules.
- Drag files in from Finder. Download files and whole folders.
- Uploaded files keep sensible permissions and are no longer open to everyone.

### The file browser
- Sort, filter, search the whole server, show hidden files, pin favourite folders.
- Right-click for: edit in the app, download, zip, open an archive, rename, permissions, copy path, move to the bin, delete forever.
- A bin on the server (`~/.laramac-trash`) so a delete can be undone.
- A text editor that keeps the file's permissions when saving.
- "Open a terminal here" and "Add my key to this server".

### The terminal
- Up to six tabs, saved commands as one-click buttons, font size, save the session to a file.
- It reconnects by itself if the line drops.
- **Asks before risky commands**: a big paste, or something that deletes folders, wipes a disk or switches the server off, shows what it will do first. This also covers your saved command buttons.

### Safer servers
- Mark a server as Production, Staging or Development. Production shows a red stripe, and deleting there asks you to type the server's name.
- **Read only** servers: you can look and download, nothing else.
- **Touch ID lock** for the Remote servers page (Settings).
- A private activity log of what Laramac did on each server, kept on your Mac with secrets removed.
- Laramac refuses to upload your own keys and password folders (.ssh, .aws and so on).
- Make a new key right in the app, and import servers from your SSH settings.

### Claude help (off until you turn it on)
- Settings, Remote servers, Claude help. Then **Troubleshoot** and **Ask Claude** appear on a server.
- Laramac runs a fixed read-only check, removes secrets from the result, and saves a report on your Mac. Claude Code or the Claude app reads that report. Claude never gets your password, key or access.

### Notifications
- Notifications are now clear and professional: no more empty notices. Unread dots, and buttons like Show in Finder or Open.

### Known limits
- The speed limit works for SFTP, not FTP.
- Touch ID and opening Claude from the app could not be tested outside a real Mac.
## 1.0.0 (16 November 2026)

Version 1.0: a full review of every screen, with pages made shorter and clearer.

### First run
- **What do you build?** PHP sites, JavaScript apps or both. Setup then shows only what fits.
- The tour is five stops and is offered, not forced.
- The Overview shows one setup card, not the whole service list again.

### Sites
- Every site row says whether it is ready, stopped or needs setup, and its buttons have words.
- A banner tells you when your sites cannot open yet, with the button that fixes it.
- A site's tabs are grouped (Run, Data, Logs and so on) and fit on one row. Extra names moved to the site's own page.

### Code review, rebuilt as three steps
- What to review, who reviews it, start. Only reviewers that are set up are shown, and a greyed-out Start button says why.
- **Explain simply** and **Copy as an issue** on findings.
- Skill sets from other security teams are no longer downloaded on their own: Laramac asks first.

### AI tools
- Four plain choices: use my Claude account, use a model on this Mac, use free keys, other tools. Each shows only what it needs.

### Settings and Updates
- Settings is six tabs, with Appearance first. Help text is no longer cut off.
- Updates shows the newest notes and folds the rest away.
- "Starter" is now "New project". Packages, Updates and Settings have labels.

### Laramac Code
- **Safer:** a project's own code (tasks, debuggers, extensions that run it) now only runs after you say you trust the folder. You are asked once, and one tick covers your whole projects folder.
- **Faster start:** a new install gets the core extensions. Python, Go and Rust extensions come when you have a project in that language, and the rest are one click away.
- Checks on save wait for a pause, so auto-save does not run them over and over.

### Fixed
- The activity panel pushed the top bar off the screen.
- Wrong numbers: the skill count, the size of Laramac Code, and Databases counting things that are not databases.
- The copy button next to addresses was invisible.

