import dragons_brasa
import dragons_breu
import dragons_giants
import dragons_ilheu
import dragons_props

KINDS = {
    'brasa': (dragons_brasa.RIG, dragons_brasa.brasa),
    'breu': (dragons_breu.RIG, dragons_breu.breu),
    'ilheu': (dragons_ilheu.RIG, dragons_ilheu.ilheu),
    'marulho': (dragons_giants.MARULHO_RIG, dragons_giants.marulho),
    'fossa': (dragons_giants.FOSSA_RIG, dragons_giants.fossa),
    'coal': (dragons_props.COAL_RIG, dragons_props.coal),
    'net': (dragons_props.NET_RIG, dragons_props.net),
    'crag': (dragons_props.CRAG_RIG, dragons_props.crag)
}
SOLIDS = [dragons_ilheu.solids]
