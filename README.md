# Clover Library

Clover Library is a working build of the Folio design handoff: rate books, shelve them, track what you are reading, write reviews, keep lists, and browse a Top 100 of classics ranked by its members’ ratings. Everything members save is kept in MySQL, through a small PHP API.

## Run it

The app needs PHP 8.1 or newer and MySQL or MariaDB. XAMPP has both.

### The quick way, on Windows with XAMPP

1. Unzip the folder anywhere: right-click the zip and choose **Extract All**.
2. Double-click **Start Clover Library** in the extracted folder.

It starts MySQL if XAMPP's MySQL is not running yet, runs the site on PHP's own web server at http://localhost:8090, and opens it in the browser. If that port is taken it uses the next free one, and the window says which. Press a key in that window to stop the site. Windows may ask whether to run a file that came from the internet: choose **Run**.

It looks for XAMPP in the XAMPP that holds this folder, then in `C:\xampp`, `D:\xampp` and `E:\xampp`. Set `XAMPP_HOME` to use XAMPP from somewhere else.

### With Apache

1. Put this whole folder in XAMPP's `htdocs` folder and name it `arolds-library`:
   - Windows: `C:\xampp\htdocs\arolds-library`
   - Mac: `/Applications/XAMPP/htdocs/arolds-library`
2. Open the XAMPP Control Panel and start **Apache** and **MySQL**.
3. Go to http://localhost/arolds-library/

The folder, the web address and the database keep the project’s first name, Arold’s Library (`arolds-library` and `arolds_library`). Only the name on screen changed.

The first visit makes the `arolds_library` database and its tables, and copies the 100 books into MySQL. There is nothing to import by hand. If MySQL is not running, the page says so instead of loading.

The connection settings are in `api/config.php`. They hold XAMPP's defaults: user `root`, no password. http://localhost/arolds-library/test_db.php checks the connection and lists every table with how many rows it has.

To use PHP's own web server instead of Apache (MySQL still has to be running):

```powershell
py -3 serve.py
```

That serves the app at http://localhost:4173. Pass another port as the first argument, and use `python3 serve.py` on a Mac.

### The online copy, at https://clover-library.github.io

GitHub Pages cannot run PHP or MySQL, so the online copy is the same app with `js/local.js` in place of the server. `index.html` loads it: it answers every request `api/` would, with the same rules, and keeps accounts, shelves, ratings, reviews and lists in each visitor's own browser (localStorage). Everyone who opens the online copy has a library of their own, and nothing they save reaches anyone else or this computer's MySQL.

Served from this computer (localhost), `index.html` sends you on to `index.php`, the full version. To try the browser-only copy here, serve the folder as plain files under a name other than localhost, such as `py -3 -m http.server 8123` and then http://clover.localhost:8123.

On the login page, **Use the demo account** signs you in as a member whose shelves are already filled. The demo account is made the first time someone uses it. You can also sign up, or browse the Top Charts and book pages without an account.

To read or change the code, open the `arolds-library` folder in Visual Studio Code.

## What is where

| Path | What it holds |
| --- | --- |
| `index.php` | The page. Before sending it, PHP looks up who is signed in and the library's ratings, and puts them in the page |
| `index.html` | The online copy without a server (GitHub Pages); on localhost it sends you on to `index.php` |
| `api/config.php` | Where MySQL is: host, port, user, password, database name |
| `api/lib.php` | Shared server code: the connection, sign-in sessions, JSON replies, the library's numbers |
| `api/schema.php` | The tables (made and updated by themselves), the copy of the book list in MySQL, the demo member |
| `api/account.php`, `books.php`, `reviews.php`, `lists.php`, `notes.php` | What the page calls: accounts, shelves and ratings, reviews and "helpful" votes, lists, notifications |
| `css/folio.css` | The design system and every style, including phone and tablet layouts |
| `js/util.js` | Small helpers: safe HTML templates, DOM, formatting, hashing |
| `js/motion.js` | Springs, page transitions, gestures, confetti, Reduce Motion |
| `js/data.books.js` | The 100 books, with their page counts. Change it and the server copies the change into MySQL on the next visit |
| `js/data.credits.js`, `js/data.seed.js` | Cover credits, and the demo account's sign-in |
| `js/catalog.js` | The library's ratings, ranks, genres, search |
| `js/store.js` | Accounts and everything a member saves. The only file that talks to `api/` |
| `js/local.js` | The browser-only stand-in for `api/`, used by the online copy (`index.html`) |
| `js/ui.js` | Shared pieces: poster headlines, clover ratings, shelf button, menus, sheets, toasts, sliders |
| `js/shell.js` | Sidebar (tab bar on phones), search, notifications, account menu |
| `js/pages/*.js` | One file per screen |
| `js/router.js`, `js/app.js` | Routes and start-up |
| `assets/covers/` | Cover images (`l/` 500 px wide, `s/` 120 px wide) and `CREDITS.md` |
| `tools/check.py` | An end-to-end check that drives the app in a real browser |
| `tools/reset_password.php` | Sets a new password for a member who forgot theirs |
| `db.php`, `test_db.php` | A plain `$conn` for your own PHP scripts, and the connection check |
| `serve.py` | Runs the app on PHP's own web server |

## Check that it still works

With MySQL running:

```powershell
py -3 tools\check.py
```

On a Mac, run `python3 tools/check.py`. The check drives the app in headless Chrome or Edge:

- it signs in with the demo account and visits every page at desktop, phone and tablet sizes;
- it rates and shelves a book, moves the progress slider, types a page number and writes a review, then checks that all of it reached MySQL;
- a second member finds the review and marks it helpful;
- it searches, and uses touch on the phone layout.

It runs PHP's own web server on a spare port with a throwaway browser profile. It also uses a separate database, `arolds_library_check`, which it makes fresh and drops at the end. Your own accounts and shelves are not touched, and Apache does not need to be running.

The check finds XAMPP's PHP by itself; to use another one, pass `--php` with its path. It takes a few minutes. Add `--shots some-folder` to keep screenshots of the main screens.

## Your data

Accounts, shelves, ratings, reading progress, reviews, "helpful" votes, lists and notifications are kept in the `arolds_library` database. You can browse them in phpMyAdmin at http://localhost/phpmyadmin. Passwords are stored as PHP `password_hash` hashes, never as plain text.

Ratings are clovers. A rating of 1 is a single leaf in a washed-out, greyish green; each step up adds a leaf and a greener, brighter green, and a 5 is a gold five-leaf clover. To rate a book, pick one of the five clovers under **Your rating**.

The **library rating** on each book is the average of every member's ratings, shown with the clover it rounds to. The number beside it is how many members rated it.

The Top Charts rank books by that average, weighed against how many ratings each book has, so a single 5 does not outrank fifty ratings averaging 4.8. Books nobody has rated yet come last, in the catalogue's original order. "▲ 2 this week" compares today's rank with the rank the ratings from a week ago gave.

Reading progress is counted in pages. Each book's page count, in `js/data.books.js`, is roughly that of a common paperback edition. Change it there if yours differs; progress already saved past the new last page is brought back to it.

Signing in uses a cookie. With **Remember me** you stay signed in for 30 days; without it, closing the browser signs you out.

**Forgot password?** There is no reset email. Whoever runs the library sets a new password from the command line. It asks for the new password, or takes it as a second argument:

```powershell
C:\xampp\php\php.exe C:\xampp\htdocs\arolds-library\tools\reset_password.php juan.reads
```

On a Mac, PHP is at `/Applications/XAMPP/xamppfiles/bin/php`. You can give the account's username or its email.

**Profile → Your data** downloads a copy of your shelves. **Profile → Demo data** puts the demo account back the way it started. **Profile → Delete account** removes the account and everything on it from MySQL.

## Look

The colours are clover-leaf greens: forest-green ink and borders, clover green for buttons and anything picked, soft clover greens for panels, and a pale paper with a light grain. A small hint of lime sits in the glow in the top corner, the top of the sidebar, text you select, the notification badge and the shine on progress bars. Gold is kept for five-leaf clovers and the small glints beside script words. The logo is a book with a four-leaf clover in the middle of its cover. Page titles are set like posters, in condensed capitals with a word in script laid across them; book titles and panel headings use a Didone serif with swash capitals. All of it is set by the tokens at the top of `css/folio.css`.

## Motion

Movement runs on spring physics, so it can be interrupted and picks up from wherever it is. Covers travel between a list and the book page, selection pills glide, sheets can be dragged down and flicked away on a phone, and numbers roll when they change. Page transitions use the View Transitions API; browsers without it change pages without the slide.

Reduce Motion is respected, from the system setting or from **Profile → Reduce motion**: movement goes away and pages cross-fade.

## Shortcuts

`⌘K` (or `Ctrl K`) and `/` open search. Arrow keys work in the search results, clover ratings, shelf controls and the progress slider.

## Covers and fonts

The covers are early-edition scans, original illustrations and period posters, nearly all from Wikimedia Commons. Sources and licences are listed in `assets/covers/CREDITS.md`, and each book page credits its own cover.

Fonts load from Google Fonts: Anton for the condensed capitals and numbers, Playfair Display for book titles, panel headings and the italic words in page titles, and Space Grotesk for everything else. Without an internet connection the app still works and falls back to system fonts.
