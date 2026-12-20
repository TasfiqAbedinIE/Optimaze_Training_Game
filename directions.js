// Directions refer to the fixed campus artwork. All destinations can be
// selected in the story editor without adding mission-specific logic.
const landmarks={
 HR:'At the north junction, turn left. Look for the red roof in the upper left corner. The door faces down.',
 Cutting:'Take the road right from the gate, then turn up. The orange building on your left has a door on its right side.',
 Printing:'Follow the upper road right to the purple building. Walk around to the bottom entrance.',
 Embroidery:'Turn up at the gate junction. Look right for the green building with a door facing the road.',
 Sewing:'Take the upper road right. The long blue building has its entrance in the middle, facing down.',
 Store:'Follow the road past Printing to the far right, then turn up. The orange store has a door on its left side.',
 'IE Office':'Follow the upper road past Sewing. Look above the road for a short slate-blue building with a south entrance.'
}
const boards=[
 [],
 ['← Security gate','↑ Cutting and Embroidery','↑ North junction for HR and Sewing'],
 ['← HR · red roof','→ Sewing · long blue roof','→ Office junction for IE, Printing and Store','↓ Cutting, Embroidery and gate'],
 ['↖ Sewing and HR','↗ IE Office','↘ Printing and Store','← North junction'],
 ['↑ Store','← Printing','↖ IE Office and Sewing','← Follow the road back to the gate']
]
export function directions(index,target){
 if(index)return boards[index]
 return ['Follow the road to the right and turn up at the first signboard.',
  landmarks[target]||'The north junction leads to HR and Sewing. Follow the signs east for the IE Office, Printing and Store.']
}
