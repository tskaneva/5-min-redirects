# Как работи сайтът / How the site works

## Български

### Откъде се редактират връзките

Редактирайте [subjects.txt](subjects.txt). На всеки ред въведете код и адрес, разделени с `|`. След още една черта можете да добавите заглавие.

```text
math | https://example.com/lesson | Математика
temporary |
form | https://example.com/survey
```

Кодът определя публичния адрес. Например `math` води към `/math/`. Използвайте уникални кодове с малки латински букви, цифри и тирета. Кодът трябва да започва с буква или цифра. `assets` е запазен. Можете да разделите кода и адреса с интервал. Ако адресът започва директно с домейн, генераторът добавя `https://`. Например `cv https://example.com/quiz` и `cv | example.com/quiz` водят до един и същ адрес. Можете да комбинирате съкращенията и да напишете `cv example.com/quiz | Упражнение`. Изрично въведените `http://` и `https://` се запазват. Ако заглавието липсва или е празно, картата се показва като „Липсва име“. Снимка в `links/math/background.jpeg` се намира автоматично.

Кодовете `temporary` и `form` показват отделни карти под предметите. За да скриете някоя от тях, изтрийте реда или оставете празен адрес. Празните редове и коментарите, започващи с `#`, се пропускат. При грешка локалният build посочва номера на реда и генерира преглед с валидните връзки. GitHub Actions спира преди публикуване, докато грешният ред се поправи.

### Планиране на връзка

За график добавете началото и края след адреса на същия ред. Заглавието остава последно.

```text
temporary | https://example.com/quiz | 2027-01-20T14:30+02:00 | 2027-01-20T14:45+02:00 | Упражнение
cv | https://example.com/vision | 2027-01-20T15:00+02:00 | | Компютърно зрение
```

Вторият пример оставя края празен, така че картата остава видима след 15:00. За връзка без график форматът е `код | адрес | заглавие`.

За местен час в България използвайте `+02:00` през зимата и `+03:00` през лятото. Може и UTC с `Z`. След като страницата е публикувана, браузърът сверява часа с HTTP заглавката `Date` в отговор от самия сайт. В началния час картата се появява, а адресът ѝ започва да пренасочва. При зададен краен час картата се скрива и адресът показва съобщение, че връзката е затворена. Крайният час трябва да е след началния. При временен проблем със сверяването браузърът опитва отново. Адресът присъства в публичния код на страницата и може да се види предварително.

### Какво става след промяна

1. Запазвате промените и ги качвате с commit в клона `main`. Промяна в друг клон не публикува сайта, докато не попадне в `main`.
2. GitHub Actions стартира [workflow-а](.github/workflows/folder-index-generator.yml). Той може да се пусне и ръчно от **Actions → Deploy to GitHub Pages → Run workflow**.
3. Workflow-ът взема файловете от хранилището, подготвя Node.js 24, възстановява кеша на `.site-assets/` и генерира HTML с `node scripts/generate-site.cjs --strict`. При наличен кеш генерирането и проверките за `subjects.txt` работят директно с Node.js. При липсващ кеш workflow-ът инсталира зависимостите с `pnpm install --frozen-lockfile` и изпълнява `pnpm run build:assets`, който компилира Tailwind CSS и копира нужните файлове на Raleway; сайтът ги зарежда локално. Ключът на кеша зависи от `pnpm-lock.yaml`, `assets/site.css` и `scripts/build-assets.cjs`, а не от `subjects.txt`. При промяна само на предметите assets обикновено се възстановяват от кеша. При първо изпълнение или изтекъл кеш те се изграждат отново. Node.js се използва на сървъра за генериране; посетителите не трябва да го инсталират.
4. [Генераторът](scripts/generate-site.cjs) чете записите от `subjects.txt` и проверява идентификаторите, имената, адресите и наличието на изображенията. При невалиден ред изпълнението се проваля и тази версия не се публикува. Резултатът и грешките са в раздела **Actions**.
5. За всеки запис генераторът създава `<id>/index.html`, а в `dist/` създава началния `index.html`. Директорията `dist/` се изчиства при всяко генериране и съдържа само нужните страници, изображения и assets. Картите се показват в реда от JSON, а временната карта е отделно под тях. Във футъра се записват датата и часът на генериране за София.
6. Workflow-ът проверява генерираните файлове с `node --test`, след което качва `dist/` като Pages artifact и ги публикува в GitHub Pages. Публикуването отнема време: проверете дали изпълнението в **Actions** е успешно, преди да очаквате промяната на сайта. Workflow-ът не записва генерираните файлове обратно в хранилището и не обновява `readme.md`.
7. Посетителят отваря началната страница и избира карта. Генерираният HTML за съответния предмет го пренасочва към `url` чрез HTML meta refresh. Ако автоматичното пренасочване не сработи, на страницата има и обикновена връзка. За картите и пренасочването не е необходим JavaScript.

Например след промяна на `url` за `db` и успешно публикуване, картата „Бази данни“ ще отваря генерирана страница `/db/`, която води към новия адрес.

### Кеширане и обновяване

В адреса на всяка карта има параметър `?v=...`, изчислен от нейния `url`. Когато целевият адрес се промени, параметърът също се променя. Така новата начална страница сочи към различен адрес на страницата за пренасочване и намалява вероятността браузърът да използва старата ѝ версия. Ако се промени само името или изображението, този параметър остава същият.

Самата начална страница също може да е кеширана: стара версия показва и стара дата, и стари връзки. Бутонът **„Обнови страницата“** добавя нов параметър с текущия час към адреса, за да поиска страницата под различен URL. Бутонът използва JavaScript; ако той е изключен или не работи, може да опитате **Ctrl + F5** или **Ctrl + Shift + R**. Нито параметърът, нито бутонът гарантират заобикаляне на всеки междинен кеш. Старите директни адреси като `/db/`, отваряни без параметър, също могат да останат кеширани.

### Премахване и местна проверка

Премахването на запис или промяната на `id` премахва старата карта и страницата ѝ от следващото публикуване, защото `dist/` се създава наново. Вече кеширани версии на стари адреси все още може временно да са достъпни. Изходните файлове в хранилището не се изтриват. Списъкът в `readme.md` се редактира ръчно.

За местно генериране с инсталирани Node.js и pnpm изпълнете в корена:

```sh
pnpm install --frozen-lockfile
pnpm run build
```

Това пресъздава `dist/`, компилира стиловете и изпълнява проверките. Изходните HTML файлове в хранилището не се променят. Самото изпълнение локално не публикува сайта.

## English

### Where to edit links

Edit [subjects.txt](subjects.txt). Put one link on each line. Separate the page ID, URL and optional title with `|`.

```text
math | https://example.com/lesson | Mathematics
temporary |
form | https://example.com/survey
```

The ID becomes the public path. For example, `math` maps to `/math/`. Use unique IDs made of lowercase Latin letters, digits and hyphens, starting with a letter or digit. `assets` is reserved. A space can separate the ID from the URL. If the address starts with a domain, the generator adds `https://`. For example, `cv https://example.com/quiz` and `cv | example.com/quiz` resolve to the same URL. You can combine both shortcuts and write `cv example.com/quiz | Exercise`. Explicit `http://` and `https://` are preserved. A missing or blank title displays “Липсва име”. The generator automatically uses an image at `links/math/background.jpeg`.

The `temporary` and `form` entries appear below the subjects. Remove either line or leave its URL blank to hide it. Blank lines and comments starting with `#` are ignored. A local build reports bad line numbers and previews the valid links. GitHub Actions stops before deployment if a line is invalid.

### Scheduling a link

To schedule a link, put the start and end times after the URL on the same line. The title goes last.

```text
temporary | https://example.com/quiz | 2027-01-20T14:30+02:00 | 2027-01-20T14:45+02:00 | Exercise
cv | https://example.com/vision | 2027-01-20T15:00+02:00 | | Computer Vision
```

The second example leaves the end time blank, so the card stays visible after 15:00. For an unscheduled link, use `ID | URL | title`.

For Bulgarian local time, use `+02:00` in winter and `+03:00` in summer, or use UTC with `Z`. Once the page is deployed, the browser checks the `Date` header from the site's HTTP response. At the start time the card appears and its path redirects. With an end time, the card is hidden again and the path displays a closed message. The end time must be later than the start. If the time check fails, the browser retries. The destination is present in the public page source and can be seen before release.

### What happens after a change

1. Save the changes and commit them to the `main` branch. A change on another branch does not publish the site until it reaches `main`.
2. GitHub Actions starts the [workflow](.github/workflows/folder-index-generator.yml). It can also be started manually under **Actions → Deploy to GitHub Pages → Run workflow**.
3. The workflow checks out the repository, sets up Node.js 24, restores the `.site-assets/` cache and generates HTML with `node scripts/generate-site.cjs --strict`. On a cache hit, generation and checks for `subjects.txt` run directly with Node.js. On a cache miss, the workflow installs dependencies with `pnpm install --frozen-lockfile` and runs `pnpm run build:assets`, which compiles Tailwind CSS and copies the required Raleway font files; the site serves them locally. The cache key depends on `pnpm-lock.yaml`, `assets/site.css` and `scripts/build-assets.cjs`, not `subjects.txt`. A subjects-only change will normally reuse cached assets. The assets are rebuilt on the first run or when the cache expires. Node.js runs on the build server; visitors do not need to install it.
4. The [generator](scripts/generate-site.cjs) reads `subjects.txt` and checks identifiers, names, destinations and whether images exist. An invalid line fails the run, so that version is not deployed. Find the result and errors under **Actions**.
5. For each entry, the generator creates `<id>/index.html` and creates the home `index.html` inside `dist/`. The `dist/` directory is cleaned on every build and contains only the required pages, images and assets. Cards follow the order in the file, with the temporary card separately below them. The footer records the generation date and time in the Sofia time zone.
6. The workflow checks generated files with `node --test`, then uploads `dist/` as a Pages artifact and deploys them to GitHub Pages. Deployment takes time: check for a successful run under **Actions** before expecting the change on the site. The workflow does not commit generated files back to the repository or update `readme.md`.
7. A visitor opens the home page and selects a card. The generated subject HTML redirects them to `url` using an HTML meta refresh. The page also provides a normal link if the automatic redirect fails. Cards and redirects do not require JavaScript.

For example, after changing the `db` URL and deploying successfully, the “Бази данни” card opens the generated `/db/` page, which leads to the new destination.

### Caching and refresh

Each card address includes a `?v=...` parameter calculated from its `url`. When the destination changes, the parameter changes too. The new home page therefore points to a different redirect page URL, reducing the chance of loading its old cached version. Changing only the name or image does not change this parameter.

The home page itself can also be cached: an old version shows an old date and old links. The **„Обнови страницата“** button adds a parameter containing the current time to request the page under a different URL. The button uses JavaScript; if JavaScript is disabled or fails, try **Ctrl + F5** or **Ctrl + Shift + R**. Neither the parameter nor the button guarantees bypassing every intermediate cache. Old direct URLs such as `/db/`, opened without a parameter, can remain cached too.

### Removal and local checks

Removing an entry or changing its `id` removes the old card and page from the next deployment because `dist/` is recreated. Cached versions of old URLs may still temporarily be accessible. Source files in the repository are not deleted. The list in `readme.md` is maintained manually.

To generate locally with Node.js and pnpm installed, run from the repository root:

```sh
pnpm install --frozen-lockfile
pnpm run build
```

This recreates `dist/`, compiles the styles and runs the checks. Source HTML files in the repository are not changed. Running it locally does not deploy the site.

### Tailwind compatibility / Съвместимост с Tailwind

Tailwind CSS 4 е предназначен за съвременни браузъри. Основният изглед използва и обикновени CSS правила, но работа във всеки стар браузър не е гарантирана; проверете конкретните браузъри на използваните компютри.

Tailwind CSS 4 targets modern browsers. The main layout also uses ordinary CSS rules, but compatibility with every older browser is not guaranteed; test the browsers on the computers in use.
