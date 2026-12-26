"""Extraire le texte d'un document, sans que rien quitte la machine.

Un PDF telecharge porte son texte. Une ordonnance photographiee n'est qu'une
image : il faut la lire. Windows embarque un moteur de reconnaissance
(`Windows.Media.Ocr`), hors ligne et deja installe : on le pilote par
PowerShell, sans dependance a ajouter. Ailleurs, l'image est rangee sans etre
lue, et l'interface le dit.
"""
import base64
import io
import os
import re
import subprocess
import sys
import zipfile

EXTENSIONS = {"pdf", "png", "jpg", "jpeg", "webp", "heic", "bmp", "tif", "tiff",
              "txt", "md", "csv", "docx", "pptx", "ppsx", "xlsx"}
IMAGES = {"png", "jpg", "jpeg", "webp", "heic", "bmp", "tif", "tiff"}

# Un texte plus court n'est pas un document lu : c'est un en-tete, ou le numero
# de page qu'un scanner a ajoute par-dessus une image.
MINIMUM_UTILE = 40
TEXTE_MAX = 200_000
DELAI_OCR = 90

# Le chemin passe par l'environnement, jamais dans le script : un nom de
# fichier contenant une apostrophe ou un `$(...)` serait sinon execute.
SCRIPT_OCR = r"""
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType=WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType=WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType=WindowsRuntime]
$null = [Windows.Graphics.Imaging.SoftwareBitmap, Windows.Graphics, ContentType=WindowsRuntime]
$null = [Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage.Streams, ContentType=WindowsRuntime]
$null = [Windows.Data.Pdf.PdfDocument, Windows.Data.Pdf, ContentType=WindowsRuntime]
$methodes = [System.WindowsRuntimeSystemExtensions].GetMethods() |
  Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 }
$avecResultat = @($methodes | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
$sansResultat = @($methodes | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction' })[0]
function Attendre($op, $type) {
  $t = $avecResultat.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait(); $t.Result
}
function AttendreFin($op) { $t = $sansResultat.Invoke($null, @($op)); $t.Wait() }

$moteur = $null
foreach ($l in [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages) {
  if ($l.LanguageTag -like 'fr*') { $moteur = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($l); break }
}
if (-not $moteur) { $moteur = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages() }
if (-not $moteur) { exit 3 }

function LireFlux($flux) {
  $dec = Attendre ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($flux)) ([Windows.Graphics.Imaging.BitmapDecoder])
  $max = [Windows.Media.Ocr.OcrEngine]::MaxImageDimension
  $tr = New-Object Windows.Graphics.Imaging.BitmapTransform
  $grand = [Math]::Max($dec.PixelWidth, $dec.PixelHeight)
  if ($grand -gt $max) {
    $tr.ScaledWidth = [uint32][Math]::Floor($dec.PixelWidth * $max / $grand)
    $tr.ScaledHeight = [uint32][Math]::Floor($dec.PixelHeight * $max / $grand)
  }
  $img = Attendre ($dec.GetSoftwareBitmapAsync('Bgra8', 'Premultiplied', $tr, 'RespectExifOrientation', 'DoNotColorManage')) ([Windows.Graphics.Imaging.SoftwareBitmap])
  $res = Attendre ($moteur.RecognizeAsync($img)) ([Windows.Media.Ocr.OcrResult])
  ($res.Lines | ForEach-Object { $_.Text }) -join "`n"
}

$fichier = Attendre ([Windows.Storage.StorageFile]::GetFileFromPathAsync($env:WEALFY_OCR_FICHIER)) ([Windows.Storage.StorageFile])
$pages = @()
if ($env:WEALFY_OCR_FICHIER -like '*.pdf') {
  $pdf = Attendre ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($fichier)) ([Windows.Data.Pdf.PdfDocument])
  $n = [Math]::Min($pdf.PageCount, 8)
  for ($i = 0; $i -lt $n; $i++) {
    $page = $pdf.GetPage($i)
    $flux = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
    $opt = New-Object Windows.Data.Pdf.PdfPageRenderOptions
    $opt.DestinationWidth = 1800
    AttendreFin ($page.RenderToStreamAsync($flux, $opt))
    $pages += LireFlux $flux
  }
} else {
  $flux = Attendre ($fichier.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
  $pages += LireFlux $flux
}
[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes(($pages -join "`n`n")))
"""


def ocr_disponible():
    return sys.platform == "win32"


def ocr(chemin):
    """Texte lu dans une image ou un PDF numerise. Vide si c'est impossible."""
    if not ocr_disponible():
        return ""
    env = dict(os.environ, WEALFY_OCR_FICHIER=os.path.abspath(chemin))
    commande = base64.b64encode(SCRIPT_OCR.encode("utf-16-le")).decode("ascii")
    powershell = os.path.join(os.environ.get("SystemRoot", r"C:\Windows"),
                              "System32", "WindowsPowerShell", "v1.0", "powershell.exe")
    try:
        res = subprocess.run(
            [powershell, "-NoProfile", "-NonInteractive", "-EncodedCommand", commande],
            capture_output=True, env=env, timeout=DELAI_OCR,
            # Sans ce drapeau, une console noire clignote a chaque document.
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        if res.returncode != 0:
            return ""
        return base64.b64decode(res.stdout.strip()).decode("utf-8", "replace")
    except (OSError, ValueError, subprocess.SubprocessError):
        return ""


def _pdf(donnees):
    try:
        from pypdf import PdfReader
        lecteur = PdfReader(io.BytesIO(donnees))
        return "\n".join((p.extract_text() or "") for p in lecteur.pages[:60])
    except Exception:
        # Un PDF abime ou chiffre se range quand meme : on ne perd pas un
        # document parce qu'on n'a pas su le lire.
        return ""


# Un fichier de bureautique est une archive de XML : extension -> (parties qui
# portent le texte, fin d'une ligne). Un classeur ne rend que ses mots, pas ses
# nombres : c'est ce qu'on cherche.
BUREAUTIQUE = {
    "docx": (r"word/document\.xml", r"</w:p>|<w:br[^>]*>"),
    "pptx": (r"ppt/slides/slide(\d+)\.xml", r"</a:p>|<a:br[^>]*>"),
    "xlsx": (r"xl/sharedStrings\.xml", r"</si>"),
}
BUREAUTIQUE["ppsx"] = BUREAUTIQUE["pptx"]
XML_MAX = 30_000_000


def _bureautique(donnees, extension):
    parties, fin_de_ligne = BUREAUTIQUE[extension]
    morceaux, reste = [], XML_MAX
    try:
        with zipfile.ZipFile(io.BytesIO(donnees)) as z:
            # Diapo 10 apres la 9, pas apres la 1.
            trouvees = sorted((int(m[1]) if m.lastindex else 0, i) for i, m in
                              ((i, re.fullmatch(parties, n)) for i, n in enumerate(z.namelist())) if m)
            for _, rang in trouvees:
                info = z.infolist()[rang]
                # La taille annoncee, avant de decompresser : une archive piegee
                # tient en quelques octets.
                reste -= info.file_size
                if reste < 0:
                    break
                morceaux.append(z.read(info).decode("utf-8", "replace"))
    except (KeyError, zipfile.BadZipFile, OSError):
        return ""
    texte = re.sub(r"<[^>]+>", "", re.sub(fin_de_ligne, "\n", "\n".join(morceaux)))
    for code, car in (("&lt;", "<"), ("&gt;", ">"), ("&quot;", '"'),
                      ("&apos;", "'"), ("&amp;", "&")):
        texte = texte.replace(code, car)
    return texte


def _brut(donnees):
    for encodage in ("utf-8-sig", "cp1252"):
        try:
            return donnees.decode(encodage)
        except UnicodeDecodeError:
            continue
    return donnees.decode("latin-1")


def lire_fichier(chemin, extension):
    """(texte, methode) ; methode : 'texte', 'ocr' ou 'aucune'."""
    methode, texte = "texte", ""
    if extension not in IMAGES:
        with open(chemin, "rb") as fh:
            donnees = fh.read()
        if extension == "pdf":
            texte = _pdf(donnees)
        elif extension in BUREAUTIQUE:
            texte = _bureautique(donnees, extension)
        else:
            texte = _brut(donnees)
    if extension in IMAGES or (extension == "pdf" and len(texte.strip()) < MINIMUM_UTILE):
        lu = ocr(chemin)
        if len(lu.strip()) > len(texte.strip()):
            methode, texte = "ocr", lu
    texte = texte.replace("\x00", "").strip()[:TEXTE_MAX]
    return texte, (methode if texte else "aucune")
