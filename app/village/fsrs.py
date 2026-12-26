"""Quand revoir une carte : l'algorithme FSRS-6.

Repris des formules publiees par le projet Open Spaced Repetition, avec leurs
parametres par defaut (https://github.com/open-spaced-repetition/py-fsrs, MIT).
Anki emploie la meme famille d'algorithmes.

Une carte a deux nombres. Sa STABILITE est le nombre de jours au bout desquels
il reste 90 % de chances de s'en souvenir. Sa DIFFICULTE va de 1 a 10. Chaque
reponse les fait bouger ; la prochaine date s'en deduit.

L'unite est le jour. Une carte oubliee revient dans la seance en cours, sans
paliers de minutes : c'est l'ecran de revision qui la represente.
"""
import math

W = (0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796,
     1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542)
OUBLIE, DUR, BIEN, FACILE = 1, 2, 3, 4
INTERVALLE_MAX = 3650
_DECLIN = -W[20]
_FACTEUR = 0.9 ** (1 / _DECLIN) - 1


def souvenir(stabilite, jours):
    """Probabilite de se rappeler la carte apres `jours` jours."""
    return (1 + _FACTEUR * max(0, jours) / stabilite) ** _DECLIN


def intervalle(stabilite, retention=0.9):
    """Jours a attendre pour que le souvenir tombe a `retention`."""
    jours = stabilite / _FACTEUR * (retention ** (1 / _DECLIN) - 1)
    return min(INTERVALLE_MAX, max(1, round(jours)))


def _borne(difficulte):
    return min(10.0, max(1.0, difficulte))


def _difficulte_initiale(note):
    return W[4] - math.exp(W[5] * (note - 1)) + 1


def _difficulte_suivante(difficulte, note):
    pas = -W[6] * (note - 3) * (10 - difficulte) / 9
    return _borne(W[7] * _difficulte_initiale(FACILE) + (1 - W[7]) * (difficulte + pas))


def _stabilite_meme_jour(stabilite, note):
    gain = math.exp(W[17] * (note - 3 + W[18])) * stabilite ** -W[19]
    return stabilite * (max(1.0, gain) if note >= DUR else gain)


def _stabilite_suivante(difficulte, stabilite, rappel, note):
    if note == OUBLIE:
        longue = (W[11] * difficulte ** -W[12] * ((stabilite + 1) ** W[13] - 1)
                  * math.exp((1 - rappel) * W[14]))
        return min(longue, stabilite / math.exp(W[17] * W[18]))
    return stabilite * (1 + math.exp(W[8]) * (11 - difficulte) * stabilite ** -W[9]
                        * (math.exp((1 - rappel) * W[10]) - 1)
                        * (W[15] if note == DUR else 1) * (W[16] if note == FACILE else 1))


def repondre(stabilite, difficulte, jours, note):
    """Nouvel etat (stabilite, difficulte). `stabilite` vide : premiere fois."""
    if stabilite is None:
        return W[note - 1], _borne(_difficulte_initiale(note))
    if jours < 1:
        nouvelle = _stabilite_meme_jour(stabilite, note)
    else:
        nouvelle = _stabilite_suivante(difficulte, stabilite, souvenir(stabilite, jours), note)
    return max(0.001, nouvelle), _difficulte_suivante(difficulte, note)
