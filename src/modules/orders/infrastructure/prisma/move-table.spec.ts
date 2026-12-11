import {describe,it,expect,vi} from 'vitest';
import {ConflictException} from '@nestjs/common';
import {OrderStore} from './order.store.js';
import type {Principal} from '../../../auth/application/auth.service.js';
import type {PrismaService} from '../../../../infrastructure/database/prisma/prisma.service.js';
import type {IdentityRepository} from '../../../auth/application/ports/identity.repository.js';
import type {InventoryPostingEngine} from '../../../inventory/infrastructure/prisma/inventory-posting.engine.js';
import type {TableStore} from './table.store.js';
import type {KitchenStore} from './kitchen.store.js';
import type {PaymentsStore} from '../../../payments/infrastructure/prisma/payments.store.js';
import type {CustomerSelectionPort} from '../../../customers/application/ports/customers.port.js';
import type {DeliveryStore} from '../../../delivery/infrastructure/prisma/delivery.store.js';
const actor:Principal={id:'waiter',email:'w@test.dev',nombre:'Waiter',
 sessionId:'s1',versionAutorizacion:1,debeCambiarContrasena:false};

function rig(o:{occupied?:boolean;estado?:string;modalidad?:string}={}){
 const tx={
  orden:{findUnique:vi.fn().mockResolvedValue({id:'o1',sucursalId:'b1',estado:o.estado??'ABIERTA',
   modalidad:o.modalidad??'MESA',ocupacionMesaId:'oc1'}),update:vi.fn(),count:vi.fn().mockResolvedValue(0)},
  ocupacionMesa:{findUnique:vi.fn().mockResolvedValue({id:'oc1',mesaId:'m1',personas:2}),
   findFirst:vi.fn().mockResolvedValue(o.occupied?{id:'x'}:null),updateMany:vi.fn()},
  eventoAuditoria:{create:vi.fn()},eventoOrden:{create:vi.fn()},eventoOutbox:{create:vi.fn()},outbox:{create:vi.fn()}
 };
 const engine={tx:vi.fn(async(cb:(t:unknown)=>Promise<unknown>)=>cb(tx)),allowed:vi.fn().mockResolvedValue(undefined)};
 const tables={findOrOpen:vi.fn().mockResolvedValue({id:'oc2'})};
 const store=new OrderStore({} as PrismaService,engine as unknown as InventoryPostingEngine,
  {} as IdentityRepository,tables as unknown as TableStore,{} as KitchenStore,{} as PaymentsStore,
  {} as CustomerSelectionPort,{} as DeliveryStore);
 vi.spyOn(store,'detail').mockResolvedValue({id:'o1'} as never);
 return {tx,tables,store};
}
describe('Moving an open order to another table',()=>{
 it('reassigns the order and releases the old table',async()=>{
  const {tx,tables,store}=rig();
  await store.moveTable(actor,'o1',{mesaId:'m2'});
  expect(tables.findOrOpen).toHaveBeenCalled();
  expect(tx.orden.update).toHaveBeenCalledWith(expect.objectContaining({data:expect.objectContaining({ocupacionMesaId:'oc2'})}));
  expect(tx.ocupacionMesa.updateMany).toHaveBeenCalled();
 });
 it('refuses an occupied destination',async()=>{
  const {tx,store}=rig({occupied:true});
  await expect(store.moveTable(actor,'o1',{mesaId:'m2'})).rejects.toBeInstanceOf(ConflictException);
  expect(tx.orden.update).not.toHaveBeenCalled();
 });
 it('refuses closed orders and non-table orders',async()=>{
  await expect(rig({estado:'CERRADA'}).store.moveTable(actor,'o1',{mesaId:'m2'})).rejects.toBeInstanceOf(ConflictException);
  await expect(rig({modalidad:'PARA_LLEVAR'}).store.moveTable(actor,'o1',{mesaId:'m2'})).rejects.toBeInstanceOf(ConflictException);
 });
});
