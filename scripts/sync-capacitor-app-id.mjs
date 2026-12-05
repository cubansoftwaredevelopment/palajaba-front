import { mkdir, readFile, readdir, rmdir, unlink, writeFile } from 'node:fs/promises'
import { dirname, relative, resolve, sep } from 'node:path'

const root = process.cwd()
try {
  process.loadEnvFile(resolve(root, '.env'))
} catch (error) {
  if (error?.code !== 'ENOENT') throw error
}

const appId = String(process.env.CAPACITOR_APP_ID || '').trim()
if (!appId) throw new Error('Falta CAPACITOR_APP_ID en .env.')
if (!/^[A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)+$/.test(appId)) {
  throw new Error('CAPACITOR_APP_ID debe tener formato de identificador de paquete, por ejemplo com.example.app.')
}

const googleServicesSelection = String(process.env.GOOGLE_SERVICES_JSON || '').trim().toLowerCase().replaceAll('\\', '/')
const googleServicesVariant = ['dev', 'development'].includes(googleServicesSelection)
  || /(?:^|\/)dev-google-services\.json$/.test(googleServicesSelection)
  ? 'dev'
  : ['pro', 'prod', 'production'].includes(googleServicesSelection)
    || /(?:^|\/)pro-google-services\.json$/.test(googleServicesSelection)
    ? 'pro'
    : ''
if (!googleServicesVariant) {
  throw new Error('GOOGLE_SERVICES_JSON debe ser "dev" o "pro" (también acepta el nombre del archivo).')
}
const selectedGoogleServicesName = `${googleServicesVariant}-google-services.json`

async function readOptional(path) {
  try {
    return await readFile(path, 'utf8')
  } catch (error) {
    if (error?.code === 'ENOENT') return null
    throw error
  }
}

function unique(values) {
  return [...new Set(values.filter(Boolean))]
}

function packageValue(text, pattern, label) {
  const value = text.match(pattern)?.[1]?.trim()
  if (!value) throw new Error(`No se pudo identificar ${label} en la configuración nativa.`)
  return value
}

async function walkFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true }).catch((error) => {
    if (error?.code === 'ENOENT') return []
    throw error
  })
  const files = []
  for (const entry of entries) {
    const path = resolve(directory, entry.name)
    if (entry.isDirectory()) files.push(...await walkFiles(path))
    else if (entry.isFile()) files.push(path)
  }
  return files
}

async function syncAndroidPackages(javaRoot, packageRoots, nextAppId) {
  const files = await walkFiles(javaRoot)
  const movingFiles = []
  for (const sourcePath of files) {
    if (!/\.(?:java|kt)$/.test(sourcePath)) continue
    const source = await readFile(sourcePath, 'utf8')
    const packageMatch = source.match(/^(\s*package\s+)([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)(\s*;)/m)
    if (!packageMatch) continue

    const currentPackage = packageMatch[2]
    const packageRoot = packageRoots
      .filter((candidate) => currentPackage === candidate || currentPackage.startsWith(`${candidate}.`))
      .sort((left, right) => right.length - left.length)[0]
    if (!packageRoot) continue

    const suffix = currentPackage.slice(packageRoot.length).replace(/^\./, '')
    const nextPackage = suffix ? `${nextAppId}.${suffix}` : nextAppId
    const updatedSource = source.replace(packageMatch[0], `${packageMatch[1]}${nextPackage}${packageMatch[3]}`)
    const targetDirectory = resolve(javaRoot, ...nextPackage.split('.'))
    const targetPath = resolve(targetDirectory, sourcePath.split(sep).at(-1))
    movingFiles.push({ sourcePath, targetPath, targetDirectory, updatedSource })
  }

  for (const file of movingFiles) {
    await mkdir(file.targetDirectory, { recursive: true })
    if (file.targetPath !== file.sourcePath) {
      const existing = await readOptional(file.targetPath)
      if (existing != null && existing !== file.updatedSource) {
        throw new Error(`No se puede mover ${relative(root, file.sourcePath)}: ya existe ${relative(root, file.targetPath)}.`)
      }
      if (existing == null) await writeFile(file.targetPath, file.updatedSource, 'utf8')
      await unlink(file.sourcePath)
    } else if (file.updatedSource !== await readFile(file.sourcePath, 'utf8')) {
      await writeFile(file.sourcePath, file.updatedSource, 'utf8')
    }
  }

  const oldDirectories = unique(movingFiles.map((file) => dirname(file.sourcePath)))
  for (const start of oldDirectories) {
    let directory = start
    while (directory !== javaRoot && directory.startsWith(`${javaRoot}${sep}`)) {
      try {
        await rmdir(directory)
      } catch {
        break
      }
      directory = dirname(directory)
    }
  }
}

async function updateAppIdInFile(path, oldIds, nextAppId) {
  const content = await readOptional(path)
  if (content == null) return
  let updated = content
  for (const oldId of oldIds) {
    if (oldId !== nextAppId) updated = updated.replaceAll(oldId, nextAppId)
  }
  if (updated !== content) await writeFile(path, updated, 'utf8')
}

const capacitorConfigPath = resolve(root, 'capacitor.config.json')
const capacitorConfigText = await readFile(capacitorConfigPath, 'utf8')
const capacitorConfig = JSON.parse(capacitorConfigText)
const previousConfigAppId = String(capacitorConfig.appId || '').trim()

const androidGradlePath = resolve(root, 'android/app/build.gradle')
const androidGradleText = await readOptional(androidGradlePath)
const previousAndroidNamespace = androidGradleText
  ? packageValue(androidGradleText, /namespace\s*=\s*["']([^"']+)["']/, 'namespace de Android')
  : ''
const previousAndroidAppId = androidGradleText
  ? packageValue(androidGradleText, /applicationId\s+["']([^"']+)["']/, 'applicationId de Android')
  : ''

const iosProjectPath = resolve(root, 'ios/App/App.xcodeproj/project.pbxproj')
const iosProjectText = await readOptional(iosProjectPath)
const previousIosAppIds = iosProjectText
  ? unique([...iosProjectText.matchAll(/PRODUCT_BUNDLE_IDENTIFIER\s*=\s*([^;]+);/g)].map((match) => match[1].trim()))
  : []
const oldAppIds = unique([previousConfigAppId, previousAndroidNamespace, previousAndroidAppId, ...previousIosAppIds])

const selectedGoogleServicesPath = resolve(root, `android/app/${selectedGoogleServicesName}`)
const selectedGoogleServicesText = await readOptional(selectedGoogleServicesPath)
if (selectedGoogleServicesText == null) {
  throw new Error(`No existe android/app/${selectedGoogleServicesName}.`)
}
const firebaseConfig = JSON.parse(selectedGoogleServicesText)
const firebasePackageIds = (firebaseConfig.client || [])
  .map((client) => client.client_info?.android_client_info?.package_name)
  .filter(Boolean)
if (!firebasePackageIds.includes(appId)) {
  throw new Error(`android/app/${selectedGoogleServicesName} no corresponde a CAPACITOR_APP_ID. Descarga desde Firebase la configuración de Android para ese identificador antes de sincronizar.`)
}

const iosFirebasePath = resolve(root, 'ios/App/App/GoogleService-Info.plist')
const iosFirebaseText = await readOptional(iosFirebasePath)
if (iosFirebaseText != null) {
  const firebaseBundleId = iosFirebaseText.match(/<key>BUNDLE_ID<\/key>\s*<string>([^<]+)<\/string>/)?.[1]
  if (firebaseBundleId && firebaseBundleId !== appId) {
    throw new Error('ios/App/App/GoogleService-Info.plist no corresponde a CAPACITOR_APP_ID. Descarga desde Firebase la configuración de iOS para ese identificador antes de sincronizar.')
  }
}

if (capacitorConfig.appId !== appId) {
  const updatedConfig = capacitorConfigText.replace(/("appId"\s*:\s*)"[^"]*"/, `$1${JSON.stringify(appId)}`)
  if (updatedConfig === capacitorConfigText) throw new Error('No se encontró appId en capacitor.config.json.')
  await writeFile(capacitorConfigPath, updatedConfig, 'utf8')
}

if (androidGradleText != null) {
  let updatedGradle = androidGradleText
    .replace(/(namespace\s*=\s*)(["'])[^"']+\2/, `$1"${appId}"`)
    .replace(/(applicationId\s+)(["'])[^"']+\2/, `$1"${appId}"`)
  if (updatedGradle === androidGradleText && (previousAndroidNamespace !== appId || previousAndroidAppId !== appId)) {
    throw new Error('No se pudieron actualizar namespace y applicationId en android/app/build.gradle.')
  }
  if (updatedGradle !== androidGradleText) await writeFile(androidGradlePath, updatedGradle, 'utf8')
}

const androidStringsPath = resolve(root, 'android/app/src/main/res/values/strings.xml')
const androidStringsText = await readOptional(androidStringsPath)
if (androidStringsText != null) {
  const updatedStrings = androidStringsText
    .replace(/(<string\s+name="package_name">)[^<]*(<\/string>)/, `$1${appId}$2`)
    .replace(/(<string\s+name="custom_url_scheme">)[^<]*(<\/string>)/, `$1${appId}$2`)
  if (updatedStrings !== androidStringsText) await writeFile(androidStringsPath, updatedStrings, 'utf8')
}

await syncAndroidPackages(
  resolve(root, 'android/app/src/main/java'),
  unique([previousAndroidNamespace, previousAndroidAppId, previousConfigAppId]),
  appId,
)

if (iosProjectText != null) {
  let updatedIosProject = iosProjectText.replace(/(PRODUCT_BUNDLE_IDENTIFIER\s*=\s*)([^;]+)(;)/g, (line, prefix, currentId, suffix) => {
    return oldAppIds.includes(currentId.trim()) ? `${prefix}${appId}${suffix}` : line
  })
  if (updatedIosProject !== iosProjectText) await writeFile(iosProjectPath, updatedIosProject, 'utf8')
}

await writeFile(resolve(root, 'android/app/google-services.json'), selectedGoogleServicesText, 'utf8')

const associationFiles = [
  'public/.well-known/assetlinks.json',
  'public/.well-known/apple-app-site-association',
  'android/app/src/main/assets/public/.well-known/assetlinks.json',
  'android/app/src/main/assets/public/.well-known/apple-app-site-association',
  'ios/App/App/public/.well-known/assetlinks.json',
  'ios/App/App/public/.well-known/apple-app-site-association',
].map((path) => resolve(root, path))
for (const path of associationFiles) await updateAppIdInFile(path, oldAppIds, appId)

const copiedCapacitorConfigs = [
  'android/app/src/main/assets/capacitor.config.json',
  'ios/App/App/capacitor.config.json',
].map((path) => resolve(root, path))
for (const path of copiedCapacitorConfigs) {
  const content = await readOptional(path)
  if (content == null) continue
  const copiedConfig = JSON.parse(content)
  if (copiedConfig.appId === appId) continue
  copiedConfig.appId = appId
  await writeFile(path, `${JSON.stringify(copiedConfig, null, 2)}\n`, 'utf8')
}

console.log(`Capacitor, Android, iOS, enlaces y Google Services (${selectedGoogleServicesName}) sincronizados.`)
