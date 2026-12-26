/**
 * Names worth trying on a site: the ones people really use for admin pages, old copies, tests, tools,
 * logs, documents and APIs. Written for Laramac. Nothing here changes anything when it is opened.
 */
const split = (s: string): string[] => s.trim().split(/\s+/)

/** Folders and pages, without an ending. */
export const NAMES = split(`
admin administrator admin1 admin2 adminpanel admin-panel admin_area admin-console administration adm backend back-office backoffice manage manager management control controlpanel control-panel cp cpanel panel dashboard dash console portal staff staffportal intranet internal private secure secured restricted hidden
login signin sign-in user users account accounts member members profile profiles auth sso oauth register signup sign-up forgot forgot-password customer customers client clients employee employees hr payroll finance vendor vendors partner partners agent agents
search query find help support faq contact about feedback survey surveys poll vote complaint complaints ticket tickets helpdesk chat calendar events event booking bookings appointment appointments claim claims policy policies quote quotes payment payments pay transaction transactions wallet loan loans apply application-form tracking track verify1
api api/v1 api/v2 api/v3 v1 v2 v3 rest rest/v1 graphql graphiql playground api-docs apidocs api/docs api/documentation docs documentation swagger swagger-ui swagger/index.html swagger/v1/swagger.json swagger/docs/v1 openapi openapi.yaml openapi.json api/openapi.json v3/api-docs redoc postman soap wsdl services service ws websocket webhook webhooks
api/users api/user api/me api/customers api/accounts api/config api/settings api/health api/status api/version api/admin api/orders api/products api/files api/logs api/search api/public api/test api/v1/users api/v1/config api/v1/health
test tests testing test1 test2 demo demos sample samples example examples dev develop development staging stage uat qa sandbox beta alpha preview preprod pre-prod temp tmp trial poc lab labs playground2 debug
old old1 old-site oldsite old_site backup backups back bak bkp archive archives archived copy copy1 original legacy previous version version1 versions v1.0 v2.0 2019 2020 2021 2022 2023 2024 2025 2026 new new1 newsite new-site site site1 website web web1 www home main index1 index2 default
upload uploads uploaded file files filemanager file-manager elfinder media images image img assets static public download downloads document documents docs1 attachments attachment export exports import imports report reports data datafiles storage store stored content contents resources resource res pdf pdfs invoices receipts statements forms form cv resumes careers
config configs configuration conf settings setting setup install installer installation wizard upgrade update updates includes include inc lib libs library src source app application application1 core common shared scripts script bin cgi-bin cgi vendor node_modules bower_components packages package modules module plugins plugin components component templates template themes theme layouts views cache cached session sessions
log logs logfile error errors error_log errorlog access access_log debug_log audit trace monitoring monitor metrics prometheus grafana kibana health healthcheck health-check status stats statistics analytics awstats webalizer server-status server-info nginx_status fpm-status php-fpm
phpmyadmin phpMyAdmin pma myadmin mysql mysqladmin dbadmin db database databases sql adminer pgadmin mongo-express redis phppgadmin sqlite
wp wordpress wp-admin wp-login.php wp-content wp-content/uploads wp-content/debug.log wp-content/plugins wp-includes wp-json wp-json/wp/v2/users xmlrpc.php blog blogs news press shop cart basket catalog joomla drupal moodle magento prestashop opencart typo3 umbraco sitecore sitefinity cms cms/admin
mail email webmail owa roundcube squirrelmail horde zimbra newsletter autodiscover autodiscover/autodiscover.xml ews
remote vpn citrix rdweb remoteapp gateway sslvpn ftp sftp ssh jenkins gitlab git svn jira confluence sonarqube nexus artifactory harbor portainer rancher kubernetes argo argocd airflow jupyter notebook minio rabbitmq solr elasticsearch _cat/indices consul vault swagger-resources actuator actuator/health actuator/env actuator/mappings actuator/beans actuator/loggers actuator/httptrace actuator/configprops jolokia hawtio h2-console druid druid/index.html
telescope horizon pulse log-viewer logviewer _debugbar _debugbar/open _ignition/health-check nova filament livewire storage/logs storage/logs/laravel.log storage/app storage/framework bootstrap/cache artisan _profiler _profiler/phpinfo _wdt app_dev.php config_dev.php
elmah elmah.axd trace.axd webresource.axd scriptresource.axd aspnet_client _vti_bin _vti_inf.html _layouts iisstart.htm web.config web.config.bak appsettings.json appsettings.Development.json bin/debug umbraco/login hangfire signalr/hubs odata
security security.txt .well-known/security.txt .well-known/openid-configuration .well-known/assetlinks.json .well-known/apple-app-site-association .well-known/change-password privacy terms sitemap sitemap.xml sitemap_index.xml robots.txt humans.txt crossdomain.xml clientaccesspolicy.xml manifest.json asset-manifest.json service-worker.js build-manifest.json _next/static _next/data nuxt.config.js next.config.js env env.js config.js config.json settings.json settings.js constants.js firebase-config.js runtime-config.js assets/config.json assets/env.js assets/config/config.json
video videos audio live stream streams radio podcast gallery galleries slideshow player
print printer kiosk display screen tv mobile m app1 apps android ios apk app.apk download/app.apk
partners/login client/login user/login users/login admin/login admin/index admin/dashboard admin/users admin/config admin/logs admin/upload admin/backup admin/phpinfo.php administrator/index.php account/login auth/login login/index portal/login staff/login
`)

/** Pages people leave behind, tried with the ending the site uses. */
export const PAGES = split('index admin login test test1 test2 info phpinfo php i pi config configuration settings setup install installer upgrade db dbconn connect connection database conn functions common header footer upload uploader uploadfile file files download export import report search users user register forgot reset-password dashboard home main default old backup status health debug error phpversion version adminer shell console cron-status mail sendmail contact api ajax data json feed ping check demo sample temp')

/** Whole files that should never be on a web server. */
export const LEFTOVERS = split(`.env.backup .env.prod .env.staging .env~ .env.swp .git/logs/HEAD .git/index .svn/wc.db .env .env.bak .env.old .env.save .env.local .env.dev .env.production .env.example .git/HEAD .git/config .gitignore .svn/entries .hg/requires .DS_Store .htaccess .htpasswd .bash_history .ssh/id_rsa .aws/credentials .npmrc .dockerenv .vscode/settings.json .vscode/sftp.json .idea/workspace.xml .idea/dataSources.xml sftp-config.json ftpsync.settings
backup.zip backup.tar.gz backup.sql backup.sql.gz backup.rar backup.7z site.zip website.zip www.zip web.zip html.zip public_html.zip htdocs.zip app.zip source.zip src.zip code.zip project.zip old.zip new.zip dist.zip build.zip release.zip archive.zip files.zip uploads.zip data.zip db.zip db.sql db.sql.gz database.sql database.sql.gz dump.sql dump.sql.gz data.sql mysql.sql export.sql users.sql users.csv customers.csv export.csv data.csv employees.csv contacts.csv users.xlsx data.xlsx
wp-config.php.bak wp-config.php.old wp-config.php~ wp-config.php.save wp-config.txt config.php.bak config.php.old config.php~ config.inc.php.bak config.bak config.old configuration.php.bak database.php.bak db.php.bak index.php.bak index.php.old index.php~ login.php.bak settings.php.bak web.config.old web.config.txt
composer.json composer.lock package.json package-lock.json yarn.lock Gemfile.lock requirements.txt Pipfile.lock go.mod pom.xml build.gradle Dockerfile docker-compose.yml docker-compose.yaml docker-compose.override.yml Jenkinsfile .gitlab-ci.yml .travis.yml azure-pipelines.yml bitbucket-pipelines.yml terraform.tfstate terraform.tfvars ansible.cfg inventory Vagrantfile Makefile
error_log error.log errors.log access.log debug.log app.log application.log laravel.log npm-debug.log yarn-error.log php_errors.log server.log install.log log.txt logs.txt
id_rsa id_rsa.pub server.key server.pem private.key private.pem cert.pem key.pem certificate.pfx credentials credentials.json secrets.json secrets.yml passwords.txt password.txt pass.txt users.txt notes.txt todo.txt readme.txt README.md CHANGELOG.md INSTALL.md`)

/** Parameter names worth offering to a page: a page that uses one often shows it back. */
export const PARAMS = split('id q s search query keyword term name title text msg message error err info status success alert page p url uri link next return returnUrl redirect redirect_to back goto dest continue ref lang language locale view template tpl layout theme file path doc document folder dir category cat type sort order orderby filter from to date year month user username email phone code token key action mode format callback jsonp debug test preview site host domain client customer product item subject comment content body value data label')

/** Names made from the site's own name: shop.example.com leads to shop.zip, example.sql and so on. */
export function ownNames(host: string): string[] {
  const parts = host.split('.').filter((p) => !/^(www|com|org|net|gov|edu|co|gh|uk|ng|ke|za|io|app|dev|test)$/.test(p))
  const base = [...new Set([host, ...parts, parts.join('-'), parts.join('_')])].filter(Boolean).slice(0, 6)
  return base.flatMap((b) => ['.zip', '.tar.gz', '.sql', '.sql.gz', '.rar', '.bak'].map((e) => b + e)).concat(base.filter((b) => !b.includes('.')))
}

/** The list for one site, most telling first. */
export function wordsFor(host: string, tech: string[], full: boolean): string[] {
  const t = tech.join(' ').toLowerCase()
  const ends = [/php|laravel|wordpress|symfony|codeigniter|drupal|joomla/.test(t) ? '.php' : '', /asp\.?net|iis|sharepoint/.test(t) ? '.aspx' : '', /java|tomcat|jsp|spring/.test(t) ? '.jsp' : ''].filter(Boolean)
  // Not known: PHP is the likeliest, and a wrong ending costs only a few requests.
  if (!ends.length) ends.push('.php')
  const pages = ends.flatMap((e) => PAGES.map((p) => p + e))
  const all = [...LEFTOVERS, ...ownNames(host), ...pages, ...NAMES]
  return [...new Set(full ? all : [...LEFTOVERS.slice(0, 110), ...ownNames(host).slice(0, 12), ...pages.slice(0, 45), ...NAMES.slice(0, 330)])]
}

const PAGE = /\.(php\d?|aspx?|jsp|cgi|pl)$/i
const SETTINGS = /\.(json|ya?ml|ini|conf|config|xml|env|js)$/i

/** What people leave next to a file that exists: copies an editor or a quick fix made. */
export function variantsOf(paths: string[], most = 160): string[] {
  const out = new Set<string>()
  for (const raw of paths) {
    const p = raw.replace(/^\/+/, '').split(/[?#]/)[0]
    if (!p || p.length > 120 || !/^[\w\-./]+$/.test(p) || p.includes('..') || !(PAGE.test(p) || SETTINGS.test(p))) continue
    if (/(^|\/)[^/]*(\.min\.js|jquery|bootstrap|chunk|bundle|vendor|polyfill)/i.test(p)) continue
    const cut = p.lastIndexOf('/') + 1
    const [dir, name] = [p.slice(0, cut), p.slice(cut)]
    const stem = name.replace(/\.[^.]+$/, '')
    for (const v of [`${name}.bak`, `${name}.old`, `${name}~`, `${name}.save`, `${name}.orig`, `.${name}.swp`, `${stem}.zip`, `${stem}_old${name.slice(stem.length)}`]) out.add(dir + v)
    if (out.size >= most) break
  }
  return [...out].slice(0, most)
}

/** Folder names this site really uses, from addresses seen in archives, scripts and pages. */
export function ownFolders(known: string[], host: string, most = 12): string[] {
  const seen = new Map<string, number>()
  for (const k of known) {
    let path = k
    try {
      if (/^https?:/i.test(k)) {
        const u = new URL(k)
        if (u.hostname !== host) continue
        path = u.pathname
      }
    } catch {
      continue
    }
    const parts = path.split(/[?#]/)[0].split('/').filter(Boolean).slice(0, -1)
    for (let n = 1; n <= Math.min(parts.length, 2); n++) {
      const f = parts.slice(0, n).join('/')
      if (/^[a-z][\w\-]{1,30}(\/[a-z][\w\-]{1,30})?$/i.test(f) && !/^(images?|img|css|js|fonts?|assets|static|media|wp-content|wp-includes|_next|node_modules)(\/|$)/i.test(f)) seen.set(f, (seen.get(f) ?? 0) + 1)
    }
  }
  return [...seen].sort((a, b) => b[1] - a[1]).slice(0, most).map(([f]) => f)
}

/** Files worth trying inside a folder that exists. */
export const INSIDE = split('index.php login login.php backup.zip backup.sql config.php.bak error_log .env .git/HEAD admin test.php upload.php uploads logs old users install.php info.php db.sql export.csv')
