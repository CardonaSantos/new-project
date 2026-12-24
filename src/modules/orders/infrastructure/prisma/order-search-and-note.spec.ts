import {describe,it,expect,vi} from 'vitest';
import {OrderStore} from './order.store.js';
import {appendOrderNote} from '../../domain/order.policy.js';
import type {Principal} from '../../../auth/application/auth.service.js';

const actor={id:'cashier'} as Principal;

/** Runs the worklist query and returns the filter it sent to the database. */
async function whereFor(search?:string){
 const tx={orden:{findMany:vi.fn().mockResolvedValue([]),count:vi.fn().mockResolvedValue(0)}};
 const engine={tx:vi.fn(async(cb:(tx:unknown)=>Promise<unknown>)=>cb(tx)),
  allowed:vi.fn().mockResolvedValue(undefined)};
 const unused={} as never;
 const store=new OrderStore(unused,engine as never,unused,unused,unused,unused,unused,unused);
 await store.worklist(actor,{sucursalId:'b1',search,page:1,limit:20});
 return tx.orden.findMany.mock.calls[0][0].where;
}
const byTable=(numero:string)=>({ocupacionMesa:{mesa:{numero:{equals:numero,mode:'insensitive'}}}});

describe('Open orders search',()=>{
 it('finds an order by customer name, order number or table label',async()=>{
  expect(await whereFor(' Julio ')).toEqual({sucursalId:'b1',estado:'ABIERTA',OR:[
   {numero:{contains:'Julio',mode:'insensitive'}},
   {cliente:{nombre:{contains:'Julio',mode:'insensitive'}}},
   byTable('Julio')]});
 });
 it.each([['mesa 3','3'],['Mesa3','3'],['12','12']])('reads «%s» as a table only',async(typed,numero)=>{
  expect(await whereFor(typed)).toEqual({sucursalId:'b1',estado:'ABIERTA',...byTable(numero)});
 });
 it('does not filter when the box is blank',async()=>{
  expect(await whereFor('   ')).toEqual({sucursalId:'b1',estado:'ABIERTA'});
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
