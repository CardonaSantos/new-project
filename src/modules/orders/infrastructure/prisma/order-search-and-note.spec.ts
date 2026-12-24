import {describe,it,expect,vi} from 'vitest';
import {OrderStore} from './order.store.js';
import {KitchenStore} from './kitchen.store.js';
import {searchCriteria} from './order-search.js';
import {fold} from '../../../../infrastructure/database/prisma/accent-insensitive.js';
import {appendOrderNote} from '../../domain/order.policy.js';
import type {Principal} from '../../../auth/application/auth.service.js';

const actor={id:'cashier'} as Principal;

const found=(rows:Array<{kind:string;value:string}>=[])=>({$queryRaw:vi.fn().mockResolvedValue(rows)});

/** Runs the worklist query and returns the filter it sent to the database. */
async function whereFor(search?:string,db=found()){
 const tx={orden:{findMany:vi.fn().mockResolvedValue([]),count:vi.fn().mockResolvedValue(0)}};
 const engine={tx:vi.fn(async(cb:(tx:unknown)=>Promise<unknown>)=>cb(tx)),
  allowed:vi.fn().mockResolvedValue(undefined)};
 const unused={} as never;
 const store=new OrderStore(db as never,engine as never,unused,unused,unused,unused,unused,unused);
 await store.worklist(actor,{sucursalId:'b1',search,page:1,limit:20});
 return tx.orden.findMany.mock.calls[0][0].where;
}
const byTable=(numero:string)=>({ocupacionMesa:{mesa:{numero:{equals:numero,mode:'insensitive'}}}});

describe('Open orders search',()=>{
 it('filters by the values actually stored, so accents do not have to be typed',async()=>{
  const db=found([{kind:'cliente',value:'c-jose'},{kind:'nota',value:'José, sin azúcar'}]);
  const where=await whereFor(' jose ',db);
  expect(where.AND).toHaveLength(1);
  expect(where.AND[0].OR).toEqual(expect.arrayContaining([
   {numero:{contains:'jose',mode:'insensitive'}},
   {clienteId:{in:['c-jose']}},
   {observaciones:{in:['José, sin azúcar']}},
   byTable('jose')]));
  expect(db.$queryRaw).toHaveBeenCalledOnce();
 });
 it('requires every word, each one anywhere',async()=>{
  const where=await whereFor('mesa 3 terraza',found([{kind:'sala',value:'s2'}]));
  expect(where.AND).toEqual([byTable('3'),{OR:expect.arrayContaining([
   {ocupacionMesa:{mesa:{salaId:{in:['s2']}}}}])}]);
 });
 it.each([['mesa 3','3'],['Mesa3','3'],['12','12'],['mesa Barra','Barra']])('reads «%s» as a table only',async(typed,numero)=>{
  const db=found();
  expect(await whereFor(typed,db)).toEqual({sucursalId:'b1',estado:'ABIERTA',AND:[byTable(numero)]});
  expect(db.$queryRaw).not.toHaveBeenCalled();
 });
 it('does not filter when the box is blank',async()=>{
  expect(await whereFor('   ')).toEqual({sucursalId:'b1',estado:'ABIERTA'});
 });
});

describe('Kitchen board search',()=>{
 it('narrows both the tickets and the tab counters',async()=>{
  const comanda={findMany:vi.fn().mockResolvedValue([]),count:vi.fn().mockResolvedValue(0)};
  const engine={tx:vi.fn(async(cb:(tx:unknown)=>Promise<unknown>)=>cb({comanda})),
   allowed:vi.fn().mockResolvedValue(undefined)};
  const unused={} as never;
  const db=found([{kind:'producto',value:'Pizza dos sabores'}]);
  const store=new KitchenStore(db as never,engine as never,unused,unused);
  await store.queue(actor,{sucursalId:'b1',vista:'ENTREGADAS',search:'pizza',page:1,limit:30});
  const filter=JSON.stringify({comandaLineasComoComanda:{some:{ordenLinea:{
   nombreSnapshot:{in:['Pizza dos sabores']}}}}});
  expect(comanda.count).toHaveBeenCalledTimes(5);
  for(const [args] of [...comanda.findMany.mock.calls,...comanda.count.mock.calls])
   expect(JSON.stringify(args.where)).toContain(filter);
 });
});

describe('Kitchen board order',()=>{
 it.each([['ENTREGADAS','desc'],['ACTIVAS','asc'],['PARA_ENTREGAR','asc'],['TODAS','asc']] as const)(
  'lists %s %s by the time it was sent',async(vista,direction)=>{
   const comanda={findMany:vi.fn().mockResolvedValue([]),count:vi.fn().mockResolvedValue(0)};
   const engine={tx:vi.fn(async(cb:(tx:unknown)=>Promise<unknown>)=>cb({comanda})),
    allowed:vi.fn().mockResolvedValue(undefined)};
   const unused={} as never;
   const store=new KitchenStore(unused,engine as never,unused,unused);
   await store.queue(actor,{sucursalId:'b1',vista,page:1,limit:30});
   expect(comanda.findMany.mock.calls[0][0].orderBy).toEqual([{enviadaEn:direction},{id:direction}]);
  });
});

describe('Search words',()=>{
 it('separates tables from text and ignores a lone «mesa»',()=>{
  expect(searchCriteria('José  mesa 4 7 mesa')).toEqual([{text:'José'},{table:'4'},{table:'7'}]);
  expect(searchCriteria('ORD-9ca1 2026')).toEqual([{text:'ORD-9ca1'},{text:'2026'}]);
  expect(searchCriteria('a b c d e f g h')).toHaveLength(6);
 });
 it('folds accents, eñe and capitals',()=>{
  expect(fold('ANDRÉS Peña')).toBe('andres pena');
 });
});

describe('Order note on a later round',()=>{
 it('keeps what was already written and appends the new note',()=>{
  expect(appendOrderNote('Sin azúcar',' Para llevar ')).toBe('Sin azúcar · Para llevar');
  expect(appendOrderNote(null,'Sin azúcar')).toBe('Sin azúcar');
 });
 it('leaves the order untouched without a new note',()=>{
  expect(appendOrderNote('Sin azúcar','  ')).toBeUndefined();
  expect(appendOrderNote('Sin azúcar',undefined)).toBeUndefined();
 });
 it('refuses to truncate a note that no longer fits',()=>{
  expect(()=>appendOrderNote('a'.repeat(495),'leche de almendra')).toThrow('500 caracteres');
 });
});
