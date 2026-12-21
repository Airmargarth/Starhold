// Messages between the browser and the game server, sent as JSON over one WebSocket.
import type { EnemyKind, EquipSlot, ItemId, Look, PlayerSave, SkillId, Station, Style, UiKind } from './data.ts';
import type { MapId } from './world.ts';

export type ItemOp = 'eat' | 'equip' | 'offhand' | 'drop' | 'dropAll' | 'deposit' | 'sell' | 'sellAll' | 'offer' | 'summon' | 'read';

/** Browser → server. The server checks every field; the client is never trusted. */
export type C2S =
  | { t: 'auth'; mode: 'login' | 'register' | 'token'; name: string; pass: string }
  | { t: 'logout' }
  | { t: 'walk'; x: number; y: number }
  | { t: 'obj'; id: number; alt?: boolean }
  | { t: 'travel'; to: string }
  | { t: 'dial'; glyphs: number[] }
  | { t: 'attack'; id: number }
  | { t: 'take'; id: number }
  | { t: 'item'; slot: number; op: ItemOp }
  | { t: 'unequip'; slot: EquipSlot }
  | { t: 'withdraw'; item: ItemId; n: number; noted?: boolean }
  | { t: 'loadout'; op: 'save' | 'wear' | 'clear'; k: number }
  | { t: 'hiscores' }
  | { t: 'pet' }
  | { t: 'market'; op: 'view' } | { t: 'market'; op: 'list'; slot: number; qty: number; price: number } | { t: 'market'; op: 'buy'; id: number; qty: number } | { t: 'market'; op: 'cancel'; id: number }
  | { t: 'bounty'; op: 'new' | 'buy'; id?: string }
  | { t: 'hydro'; op: 'plant' | 'harvest'; plot: number; slot?: number }
  | { t: 'job'; op: 'pick' | 'abandon' | 'holders'; id?: string }
  | { t: 'ability'; id: string }
  | { t: 'tank'; id: string }
  | { t: 'depositAll' }
  | { t: 'sellCargo' }
  | { t: 'buy'; item: ItemId }
  | { t: 'craft'; station: Station; idx: number; n: number }
  | { t: 'quest'; op: 'accept' | 'continue'; q: string }
  | { t: 'quest'; op: 'kit'; q: string; kit: 'blade' | 'gun' | 'shield' }
  | { t: 'confirm'; id: number; yes: boolean }
  | { t: 'style'; v: Style }
  | { t: 'auto'; on: boolean }
  | { t: 'look'; look: Look }
  | { t: 'chat'; text: string }
  | { t: 'pm'; to: string; text: string }
  | { t: 'friend'; op: 'add' | 'remove' | 'accept' | 'decline'; name: string }
  | { t: 'group'; op: 'invite' | 'accept' | 'decline' | 'leave' | 'kick'; name: string }
  | { t: 'inspect'; name: string }
  | { t: 'trade'; op: 'request'; id: number }
  | { t: 'trade'; op: 'unoffer'; idx: number }
  | { t: 'trade'; op: 'credits'; amount: number }
  | { t: 'trade'; op: 'accept' | 'decline' }
  | { t: 'forge'; op: 'upgrade' | 'socket' | 'insert' | 'remove' | 'merge'; slot: number; gem?: number; idx?: number }
  | { t: 'event' }
  | { t: 'minigame'; score: number }
  | { t: 'prefs'; eatAt: number }
  | { t: 'lock'; slot: number }
  | { t: 'sort' }
  | { t: 'close' };

export interface PlayerView {
  id: number; name: string; x: number; y: number; face: number; pet: ItemId | null;
  hp: number; max: number; cb: number;
  anim: SkillId | null; animAt: number;
  w: ItemId | null; a: ItemId | null; h: ItemId | null; l: ItemId | null; o: ItemId | null; bk: ItemId | null; swing: boolean; shot: number; fight: boolean;
  look: [number, number, number, number, number, number, number]; // skin, suit, accent, head, body, scarf, pack
  ag: number;   // Agility level, or 0 if the Veyl have not taught them yet: draws the aura
  hop: number;  // the obstacle they are crossing, or -1
  cleave: [number, number] | null; // a two-handed swing this tick, toward this direction
  tg: number;   // the enemy they are fighting, or -1
  off2: boolean; // the offhand weapon struck this tick
}
export interface EnemyView { mhp?: number; id: number; kind: EnemyKind; x: number; y: number; hp: number; face: number; fight: boolean; swing: boolean }
export interface GroundView { id: number; x: number; y: number; item: ItemId; q: number; mine: boolean }
export interface Splat { on: 'p' | 'e'; id: number; d: number; dodge?: boolean }
/** A telegraphed boss attack: these tiles will be hit at tick `at`. */
export interface TeleView { id: number; tiles: number[]; from: number; at: number }
export interface TradeOffer { items: ItemId[]; qs?: number[]; credits: number }
export interface MarketListing { id: number; seller: string; item: ItemId; qty: number; price: number; at: number }
export interface HiscoreRow { name: string; total: number; cb: number; xp: number; lv: Record<string, number> }
export interface TradeView { with: string; stage: 1 | 2; mine: TradeOffer; theirs: TradeOffer; mySlots: number[]; meOk: boolean; themOk: boolean; theirFree: number }
/** Your own random event: only you can see it. */
export interface EventView { kind: 'bunny' | 'meteor' | 'rift'; x: number; y: number; n: number; until: number }
export interface GroupMember { name: string; hp: number; max: number; world: MapId; leader: boolean }

/** Server → browser. */
export type S2C =
  | { t: 'authFail'; reason: string; mode?: string }
  | { t: 'welcome'; id: number; name: string; save: PlayerSave; token: string; version: string; map: MapId; sig?: string }
  | { t: 'self'; save: PlayerSave }
  | { t: 'tick'; tk: number; players: PlayerView[]; enemies: EnemyView[]; dep: number[]; ground: GroundView[]; splats: Splat[]; tele: TeleView[]; ev: EventView | null; tur: { x: number; y: number }[] }
  | { t: 'msg'; text: string; c?: 'g' | 'w' | 'y' | 'r' }
  | { t: 'rare'; item: string }
  | { t: 'chat'; id: number; name: string; text: string }
  | { t: 'pm'; from: string; to: string; text: string; out: boolean }
  | { t: 'ui'; kind: UiKind | null; q?: string; npc?: string }
  | { t: 'confirm'; id: number; title: string; text: string; yes: string; no: string }
  | { t: 'dial'; obj: number; glyphs: number[]; ok: boolean }
  | { t: 'puzzle'; shrine: number; seq: number[]; idx: number; goAt: number; until: number; tk: number; end?: 'ok' | 'fail' }
  | { t: 'trade'; view: TradeView }
  | { t: 'tradeReq'; from: string; id: number }
  | { t: 'friendReq'; from: string }
  | { t: 'groupInvite'; from: string }
  | { t: 'group'; members: GroupMember[] | null }
  | { t: 'inspect'; name: string; cb: number; levels: Record<SkillId, number>; eq: Record<EquipSlot, ItemId | null>; agility: boolean }
  | { t: 'auto'; on: boolean }
  | { t: 'meteor'; x: number; y: number }
  | { t: 'minigame'; dur: number }
  | { t: 'forged'; text: string }
  | { t: 'tablet'; cave: string }
  | { t: 'xp'; skill: SkillId; amt: number }
  | { t: 'doors'; open: number[] }
  | { t: 'cds'; cds: Record<string, number>; tk: number }
  | { t: 'jobs'; holders: Record<string, string[]> }
  | { t: 'fx'; id: string; x: number; y: number; c: string; tx?: number; ty?: number }
  | { t: 'hiscores'; rows: HiscoreRow[] }
  | { t: 'market'; listings: MarketListing[]; tax: number; now: number; sold?: Record<string, { price: number; at: number }> }
  | { t: 'wboss'; b: { world: string; kind: EnemyKind; x: number; y: number; hp: number; max: number; until: number } | null; next?: number }
  | { t: 'lvl'; skill: SkillId; level: number; note: string }
  | { t: 'online'; names: string[] }
  | { t: 'kicked'; reason: string }
  | { t: 'world'; id: MapId; save: PlayerSave; sig?: string };
