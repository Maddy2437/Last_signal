import type { Scene, GameObjects } from 'phaser';
import { uiText, setUiModal } from './UiText';
import type { MissionSystem } from '@/game/campaign/MissionSystem';
import { STREET_AREA } from '@/game/world/areaCatalog';

type Mode = 'journal' | 'map';
const DEPTH = 70;

/** The record exposes only real observations and surveyed street geometry.
 * Chapter-specific instructions and undiscovered locations are not shown yet. */
export class CampaignRecordHud {
  private readonly objects: (GameObjects.Rectangle | GameObjects.Text | GameObjects.Graphics)[] = [];
  private readonly title: GameObjects.Text;
  private readonly body: GameObjects.Text;
  private readonly map: GameObjects.Graphics;
  private readonly mapLegend: GameObjects.Text;
  private mode?: Mode;

  constructor(private readonly scene: Scene) {
    const panel = scene.add.rectangle(0,0,640,360,0x0a110e,0.98).setOrigin(0).setScrollFactor(0).setDepth(DEPTH);
    this.objects.push(panel);
    const text=(x:number,y:number,value:string,size:number,color:string,wrap?:number) => {
      const object=uiText(scene,x,y,value,{fontSize:size+'px',color,...(wrap?{wordWrap:{width:wrap}}:{})},
        {display:size>=18}).setScrollFactor(0).setDepth(DEPTH+2);
      this.objects.push(object);
      return object;
    };
    this.title=text(22,15,'',20,'#c5e1bd').setName('campaign-record-title');
    this.body=text(22,52,'',12,'#dce7d8',596).setName('campaign-record-body');
    this.map=scene.add.graphics().setScrollFactor(0).setDepth(DEPTH+1).setName('campaign-record-map');
    this.objects.push(this.map);
    this.mapLegend=text(22,277,'',11,'#b7c7b4',596);
    text(22,333,'J  JOURNAL      TAB  MAP      ESC  RETURN',11,'#d9c18c');
    for(const object of this.objects) object.setVisible(false);
  }

  get open(): boolean { return this.mode !== undefined; }
  show(mode:Mode, mission:MissionSystem, position:{x:number;y:number}):void {
    this.mode=mode;
    for(const object of this.objects) object.setVisible(true);
    setUiModal(this.scene,DEPTH);
    this.title.setText(mode==='journal'?'FIELD JOURNAL':'SURVEYED AREA / ABANDONED STREET');
    this.map.setVisible(mode==='map'); this.mapLegend.setVisible(mode==='map');
    if(mode==='journal') {
      const entries=mission.journal();
      const observations=[
        mission.has('garage-exited')?'Garage exit recorded':null,
        mission.has('food-collected')?'Food recovered':null,
        mission.has('water-collected')?'Water recovered':null,
      ].filter(Boolean).join('  /  ');
      const transmission=entries.find(entry=>entry.id==='emergency-signal');
      this.body.setText([observations||'No field observations recorded.', '',
        transmission ? transmission.title+'\n'+transmission.transcript?.replaceAll('\n\n','\n') : 'No emergency broadcast recorded.'].join('\n'));
    } else {
      this.body.setText('Current location: Abandoned Street');
      const scale=0.28, x=140, y=72;
      this.map.clear().fillStyle(0x28342e).fillRect(x,y,STREET_AREA.world.width*scale,STREET_AREA.world.height*scale);
      this.map.fillStyle(0x43534c).fillRect(x,y+288*scale,STREET_AREA.world.width*scale,144*scale);
      for(const obstacle of STREET_AREA.obstacles) this.map.fillStyle(0x18231e)
        .fillRect(x+obstacle.x*scale,y+obstacle.y*scale,obstacle.width*scale,obstacle.height*scale);
      const checkpoint=STREET_AREA.checkpoint.position;
      this.map.fillStyle(0xd1b17a).fillCircle(x+checkpoint.x*scale,y+checkpoint.y*scale,4);
      this.map.fillStyle(0xc5e1bd).fillCircle(x+position.x*scale,y+position.y*scale,3);
      this.mapLegend.setText('Green: current position     Amber: garage checkpoint\nOnly the surveyed street is available.');
    }
  }
  close():void {
    this.mode=undefined;
    for(const object of this.objects) object.setVisible(false);
    setUiModal(this.scene);
  }
}
