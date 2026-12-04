# Как работи сайтът / How the site works

## Български

### Откъде се редактират връзките

[subjects.json](subjects.json) е основният файл за настройка. Масивът `subjects` съдържа предметите в реда, в който се показват. Всеки запис има:

- `id` — адресът на страницата, например `db` означава `/db/`. Използвайте уникален идентификатор с малки латински букви, цифри и тирета, започващ с буква или цифра. Промяната му променя адреса.
- `name` — текстът върху картата.
- `url` — пълният адрес, към който посетителят се пренасочва; трябва да започва с `https://` или `http://`.
- `image` — незадължителен път към изображение в хранилището, например `db/background.jpeg`. Без него картата е с тъмен фон. Самият файл на изображението трябва да е наличен в хранилището.

Пример за запис в масива:

```json
{ "id": "math", "name": "Математика", "url": "https://example.com/lesson", "image": "math/background.jpeg" }
```

Добавете запетая между записите, но не и след последния запис. Не използвайте `id` на директория с друго съдържание: генераторът записва нейния `index.html`. При промяна на име или адрес е достатъчно да редактирате съответните полета. За нов предмет добавете запис; ако използвате изображение, добавете и него.

Обектът `temporary` описва отделната карта под предметите и използва същите полета. За да я скриете, може да зададете `"temporary": null` или да премахнете полето, като запазите валиден JSON.

### Какво става след промяна

1. Запазвате промените и ги качвате с commit в клона `main`. Промяна в друг клон не публикува сайта, докато не попадне в `main`.
2. GitHub Actions стартира [workflow-а](.github/workflows/folder-index-generator.yml). Той може да се пусне и ръчно от **Actions → Deploy to GitHub Pages → Run workflow**.
3. Workflow-ът взема файловете от хранилището, подготвя Node.js 24, възстановява кеша на `assets/` и генерира HTML с `npm run build:pages`. При липсващ кеш инсталира зависимостите с `npm ci` и изпълнява `npm run build:assets`, който компилира Tailwind CSS и копира нужните файлове на Raleway; сайтът ги зарежда локално. Ключът на кеша зависи от `package-lock.json`, `site.css` и `build-assets.cjs`, а не от `subjects.json`. При промяна само на предметите assets обикновено се възстановяват от кеша. При първо изпълнение или изтекъл кеш те се изграждат отново. Node.js се използва на сървъра за генериране; посетителите не трябва да го инсталират.
4. [Генераторът](generate-site.cjs) чете JSON и проверява идентификаторите, имената, адресите и формата на пътищата към изображенията. При невалиден JSON или невалидни данни изпълнението се проваля и тази версия не се публикува. Резултатът и грешките са в раздела **Actions**.
5. За всеки запис генераторът създава `<id>/index.html`, а в корена създава началния `index.html`. Картите се показват в реда от JSON, а временната карта е отделно под тях. Във футъра се записват датата и часът на генериране за София.
6. Workflow-ът качва файловете като Pages artifact и ги публикува в GitHub Pages. Публикуването отнема време: проверете дали изпълнението в **Actions** е успешно, преди да очаквате промяната на сайта. Workflow-ът не записва генерираните файлове обратно в хранилището и не обновява `readme.md`.
7. Посетителят отваря началната страница и избира карта. Генерираният HTML за съответния предмет го пренасочва към `url` чрез HTML meta refresh. Ако автоматичното пренасочване не сработи, на страницата има и обикновена връзка. За картите и пренасочването не е необходим JavaScript.

Например след промяна на `url` за `db` и успешно публикуване, картата „Бази данни“ ще отваря генерирана страница `/db/`, която води към новия адрес.

### Кеширане и обновяване

В адреса на всяка карта има параметър `?v=...`, изчислен от нейния `url`. Когато целевият адрес се промени, параметърът също се променя. Така новата начална страница сочи към различен адрес на страницата за пренасочване и намалява вероятността браузърът да използва старата ѝ версия. Ако се промени само името или изображението, този параметър остава същият.

Самата начална страница също може да е кеширана: стара версия показва и стара дата, и стари връзки. Бутонът **„Обнови страницата“** добавя нов параметър с текущия час към адреса, за да поиска страницата под различен URL. Бутонът използва JavaScript; ако той е изключен или не работи, може да опитате **Ctrl + F5** или **Ctrl + Shift + R**. Нито параметърът, нито бутонът гарантират заобикаляне на всеки междинен кеш. Старите директни адреси като `/db/`, отваряни без параметър, също могат да останат кеширани.

### Премахване и местна проверка

Премахването на запис или промяната на `id` маха старата карта от новата начална страница, но генераторът **не изтрива** старите директории. Ако стара директория съществува в хранилището, тя може да продължи да се публикува и старият ѝ адрес да остане достъпен; премахнете или обновете и нея, ако е необходимо. Същото важи за временната директория. Списъкът в `readme.md` се редактира ръчно.

За местно генериране с инсталиран Node.js изпълнете в корена:

```sh
npm ci
npm run build
```

Това презаписва коренния `index.html` и `index.html` във всяка директория от JSON, както при build-а. Проверете резултата и промените, преди да ги записвате в commit. Самото изпълнение локално не публикува сайта.

## English

### Where to edit links

[subjects.json](subjects.json) is the main configuration file. The `subjects` array contains subjects in display order. Each entry has:

- `id` — the page path; for example, `db` means `/db/`. Use a unique identifier containing lowercase Latin letters, digits and hyphens, starting with a letter or digit. Changing it changes the address.
- `name` — the label on the card.
- `url` — the full redirect destination; it must start with `https://` or `http://`.
- `image` — an optional path to an image in the repository, such as `db/background.jpeg`. Without it the card has a dark background. The image file itself must exist in the repository.

Example array entry:

```json
{ "id": "math", "name": "Mathematics", "url": "https://example.com/lesson", "image": "math/background.jpeg" }
```

Put commas between entries, but not after the last entry. Do not use the `id` of a directory containing unrelated content: the generator writes its `index.html`. To change a name or destination, edit the corresponding fields. To add a subject, add an entry and, if used, its image.

The `temporary` object describes the separate card below the subjects and uses the same fields. To hide it, set `"temporary": null` or remove the property while keeping valid JSON.

### What happens after a change

1. Save the changes and commit them to the `main` branch. A change on another branch does not publish the site until it reaches `main`.
2. GitHub Actions starts the [workflow](.github/workflows/folder-index-generator.yml). It can also be started manually under **Actions → Deploy to GitHub Pages → Run workflow**.
3. The workflow checks out the repository, sets up Node.js 24, restores the `assets/` cache and generates HTML with `npm run build:pages`. On a cache miss it installs dependencies with `npm ci` and runs `npm run build:assets`, which compiles Tailwind CSS and copies the required Raleway font files; the site serves them locally. The cache key depends on `package-lock.json`, `site.css` and `build-assets.cjs`, not `subjects.json`. A subjects-only change will normally reuse cached assets. The assets are rebuilt on the first run or when the cache expires. Node.js runs on the build server; visitors do not need to install it.
4. The [generator](generate-site.cjs) reads the JSON and checks identifiers, names, destinations and image path format. Invalid JSON or data fails the run, so that version is not deployed. Find the result and errors under **Actions**.
5. For each entry, the generator creates `<id>/index.html` and creates the root `index.html`. Cards follow the order in JSON, with the temporary card separately below them. The footer records the generation date and time in the Sofia time zone.
6. The workflow uploads the files as a Pages artifact and deploys them to GitHub Pages. Deployment takes time: check for a successful run under **Actions** before expecting the change on the site. The workflow does not commit generated files back to the repository or update `readme.md`.
7. A visitor opens the home page and selects a card. The generated subject HTML redirects them to `url` using an HTML meta refresh. The page also provides a normal link if the automatic redirect fails. Cards and redirects do not require JavaScript.

For example, after changing the `db` URL and deploying successfully, the “Бази данни” card opens the generated `/db/` page, which leads to the new destination.

### Caching and refresh

Each card address includes a `?v=...` parameter calculated from its `url`. When the destination changes, the parameter changes too. The new home page therefore points to a different redirect page URL, reducing the chance of loading its old cached version. Changing only the name or image does not change this parameter.

The home page itself can also be cached: an old version shows an old date and old links. The **„Обнови страницата“** button adds a parameter containing the current time to request the page under a different URL. The button uses JavaScript; if JavaScript is disabled or fails, try **Ctrl + F5** or **Ctrl + Shift + R**. Neither the parameter nor the button guarantees bypassing every intermediate cache. Old direct URLs such as `/db/`, opened without a parameter, can remain cached too.

### Removal and local checks

Removing an entry or changing its `id` removes the old card from the new home page, but the generator **does not delete** old directories. If an old directory exists in the repository, it may still be deployed and its old address may remain accessible; remove or update it separately if needed. The same applies to the temporary directory. The list in `readme.md` is maintained manually.

To generate locally with Node.js installed, run from the repository root:

```sh
npm ci
npm run build
```

This overwrites the root `index.html` and the `index.html` in each configured directory, just as the build does. Review the output and changes before committing them. Running it locally does not deploy the site.

### Tailwind compatibility / Съвместимост с Tailwind

Tailwind CSS 4 е предназначен за съвременни браузъри. Основният изглед използва и обикновени CSS правила, но работа във всеки стар браузър не е гарантирана; проверете конкретните браузъри на използваните компютри.

Tailwind CSS 4 targets modern browsers. The main layout also uses ordinary CSS rules, but compatibility with every older browser is not guaranteed; test the browsers on the computers in use.
