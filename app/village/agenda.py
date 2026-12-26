"""Rendez-vous, saisis a la main ou lus dans un fichier `.ics`.

Doctolib n'ouvre pas d'acces aux patients. Mais un rendez-vous ajoute a un
agenda s'exporte en `.ics`, le format que tous les agendas partagent : c'est
cette porte-la qu'on ouvre, sans identifiant ni mot de passe a confier.
"""
import re
from datetime import datetime, timezone

from .base import ecrire, lire, new_id

EVENEMENTS_MAX = 5000


def _texte(valeur):
    return re.sub(r"\\(.)", lambda m: "\n" if m.group(1) in "nN" else m.group(1), valeur).strip()


def _instant(params, valeur):
    """Heure locale 'AAAA-MM-JJTHH:MM'. Un `Z` final est de l'UTC, a convertir ;
    une date seule est une journee entiere."""
    m = re.match(r"^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$", valeur.strip())
    if not m:
        return None
    a, mo, j, h, mi, _s, utc = m.groups()
    try:
        d = datetime(int(a), int(mo), int(j), int(h or 0), int(mi or 0))
        if utc:
            d = d.replace(tzinfo=timezone.utc).astimezone()
    except (ValueError, OverflowError, OSError):
        return None
    return d.strftime("%Y-%m-%dT%H:%M")


def lire_ics(contenu):
    """Evenements d'un `.ics`. Les repetitions ne donnent que leur premiere date."""
    # Une ligne trop longue est coupee et reprend apres un blanc (RFC 5545).
    contenu = re.sub(r"\r?\n[ \t]", "", contenu)
    evenements, courant, sous = [], None, 0
    for ligne in contenu.splitlines():
        if ligne.startswith("BEGIN:VEVENT"):
            courant, sous = {}, 0
        elif courant is None:
            continue
        elif ligne.startswith("END:VEVENT"):
            if courant.get("debut") and courant.get("statut") != "CANCELLED":
                evenements.append(courant)
            courant = None
        elif ligne.startswith("BEGIN:"):
            sous += 1                    # une alarme a ses propres champs
        elif ligne.startswith("END:"):
            sous -= 1
        elif not sous and ":" in ligne:
            tete, valeur = ligne.split(":", 1)
            nom, _, params = tete.partition(";")
            if nom == "DTSTART":
                courant["debut"] = _instant(params, valeur)
            elif nom in ("SUMMARY", "LOCATION", "UID", "STATUS"):
                courant[{"SUMMARY": "titre", "LOCATION": "lieu", "UID": "uid",
                         "STATUS": "statut"}[nom]] = _texte(valeur)
        if len(evenements) >= EVENEMENTS_MAX:
            break
    return evenements


def importer(contenu):
    evenements = lire_ics(contenu)
    for e in evenements:
        # Reimporter met a jour : un rendez-vous deplace garde son UID.
        ecrire("INSERT INTO rendez_vous(id, uid, debut, titre, lieu) VALUES (?,?,?,?,?) "
               "ON CONFLICT(uid) DO UPDATE SET debut=excluded.debut, titre=excluded.titre, lieu=excluded.lieu",
               (new_id(), e.get("uid") or f"{e['debut']}|{e.get('titre', '')}", e["debut"],
                e.get("titre") or "Rendez-vous", e.get("lieu", "")))
    return len(evenements)


def ajouter(debut, titre, lieu="", note=""):
    identifiant = new_id()
    ecrire("INSERT INTO rendez_vous(id, debut, titre, lieu, note) VALUES (?,?,?,?,?)",
           (identifiant, debut, titre, lieu, note))
    return identifiant


def liste():
    maintenant = datetime.now().strftime("%Y-%m-%dT%H:%M")
    aujourdhui = maintenant[:10]
    tous = lire("SELECT id, debut, titre, lieu, note FROM rendez_vous ORDER BY debut")
    return {"a_venir": [r for r in tous if r["debut"] >= aujourdhui],
            "passes": [r for r in tous if r["debut"] < aujourdhui][::-1]}


def supprimer(identifiant):
    return ecrire("DELETE FROM rendez_vous WHERE id = ?", (identifiant,)).rowcount > 0
