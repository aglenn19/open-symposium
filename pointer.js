// =====================================================================
//  When someone turns the particles off, this shows who is talking to whom instead:
//  one clean arc from the speaker to the listener, in the speaker's color, with an arrowhead and a bead that travels along it.
//  Lines already spoken stay on the table, faintly, so the ending is still a picture of the conversation.
// =====================================================================
'use strict';
class PlainLines {
  constructor(scene, tableY){ this.group = new THREE.Group(); this.Y = tableY + .06; this.lines = []; this.now = null; this.done = false; this.t = 0; scene.add(this.group);
    this.bead = new THREE.Mesh(new THREE.SphereGeometry(.085, 16, 12), new THREE.MeshBasicMaterial({ transparent:true })); this.bead.visible = false; this.group.add(this.bead); }
  reset(){ this.lines.forEach(l => this.drop(l)); this.lines = []; this.now = null; this.done = false; this.bead.visible = false; }
  drop(l){ l.parts.forEach(m => { this.group.remove(m); m.geometry.dispose(); m.material.dispose(); }); }
  add(ev, age){
    const c = new THREE.Color(...ev.ca), Y = this.Y, mat = () => new THREE.MeshBasicMaterial({ color:c, transparent:true, opacity:0, depthWrite:false }), l = { ev, age, look:0, parts:[], n:0 };
    const at = new THREE.Mesh(new THREE.RingGeometry(.2, .26, 40), mat()); at.rotation.x = -Math.PI/2; at.position.set(ev.A[0], Y, ev.A[1]); l.parts.push(at);              // a ring in front of whoever is speaking
    if(ev.to && ev.to !== ev.name){
      const A = new THREE.Vector3(ev.A[0], Y, ev.A[1]), B = new THREE.Vector3(ev.B[0], Y, ev.B[1]), bend = new THREE.Vector3(2*ev.M[0] - (A.x + B.x)/2, Y + 1.1, 2*ev.M[1] - (A.z + B.z)/2);      // it rises a little and goes around the statue in the middle
      l.curve = new THREE.QuadraticBezierCurve3(A, bend, B); const tip = l.curve.getPointAt(.97), way = l.curve.getTangentAt(.97);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(A, bend, B), 72, .028, 8), mat()); l.n = tube.geometry.index.count; tube.geometry.setDrawRange(0, 0);
      const head = new THREE.Mesh(new THREE.ConeGeometry(.13, .34, 20), mat()); head.position.copy(tip); head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), way); l.parts.push(tube, head);
    }
    l.parts.forEach(m => { m.renderOrder = 6; this.group.add(m); }); this.lines.push(l); if(this.lines.length > 40) this.drop(this.lines.shift()); return l;
  }
  say(ev){ this.done = false; this.now = this.add(ev, 0); }
  mark(ev){ if(ev.mood === 'ask' || !ev.A) return; if(this.now && this.now.ev === ev){ this.now = null; return; } this.add(ev, 9); }      // spoken: it stays, faintly
  settle(){ this.now = null; this.done = true; }
  update(dt, still){
    this.t += dt; const ease = 1 - Math.exp(-dt*5);
    this.lines.forEach(l => {
      l.age += dt; const live = l === this.now, grow = still ? 1 : Math.min(1, l.age/.9), g = 1 - Math.pow(1 - grow, 3); l.look += ((live ? 1 : this.done ? .8 : .16) - l.look)*ease;
      l.parts.forEach((m, i) => { m.material.opacity = l.look*(i === 0 ? (live ? 1 : this.done ? .5 : 0) : i === 2 ? (g > .96 ? 1 : 0) : 1); });
      if(l.n) l.parts[1].geometry.setDrawRange(0, Math.floor(l.n/48*g)*48); if(live && !still) l.parts[0].scale.setScalar(1 + .12*Math.sin(this.t*4));
    });
    const n = this.now, on = !!(n && n.curve && n.age > .9 && !still); this.bead.visible = on; if(on){ const u = ((n.age - .9)/1.7) % 1; this.bead.position.copy(n.curve.getPointAt(u*.95)); this.bead.material.color.copy(n.parts[1].material.color).lerp(new THREE.Color(1, 1, 1), .5); this.bead.material.opacity = Math.min(1, u*6, (1 - u)*6); }
  }
}
