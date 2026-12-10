import {describe,it,expect,vi} from 'vitest';
import {ConflictException} from '@nestjs/common';
import {Prisma} from '../../../../generated/prisma/client.js';
import {OrderStore} from './order.store.js';
import {preparedLineBlockedByPayments} from '../../domain/cancellation.policy.js';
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
const dec=(v:string)=>new Prisma.Decimal(v);

function rig(o:{paid?:string;pending?:number;prepared?:boolean}={}){
 const ticketLine={id:'k1',comandaId:'c1',cantidad:dec('1'),
  cantidadPreparada:dec(o.prepared===false?'0':'1'),listaEn:null,canceladaEn:null};
 const tx={
  orden:{findUnique:vi.fn().mockResolvedValue({id:'o1',sucursalId:'b1',estado:'ABIERTA'})},
  ordenLinea:{findFirst:vi.fn().mockResolvedValue({id:'l1',ordenId:'o1',canceladaEn:null,
   comandaLineasComoOrdenLinea:[ticketLine]}),update:vi.fn(),
   findUnique:vi.fn().mockResolvedValue({ordenId:'o1'})},
  consumoOrden:{count:vi.fn().mockResolvedValue(o.prepared===false?0:1)},
  cuenta:{findMany:vi.fn().mockResolvedValue([{id:'a1',pagado:dec(o.paid??'0')}])},
  intentoPago:{count:vi.fn().mockResolvedValue(o.pending??0)},
  comandaLinea:{update:vi.fn(),count:vi.fn().mockResolvedValue(0)},
  comanda:{update:vi.fn()},
  eventoAuditoria:{create:vi.fn()},eventoOrden:{create:vi.fn()},
  outbox:{create:vi.fn()},eventoOutbox:{create:vi.fn()}
 };
 const engine={tx:vi.fn(async(cb:(t:unknown)=>Promise<unknown>)=>cb(tx)),allowed:vi.fn().mockResolvedValue(undefined)};
 const store=new OrderStore({} as PrismaService,engine as unknown as InventoryPostingEngine,
  {} as IdentityRepository,{} as TableStore,{} as KitchenStore,{} as PaymentsStore,
  {} as CustomerSelectionPort,{} as DeliveryStore);
 const recalc=vi.spyOn(store as any,'recalc').mockResolvedValue({});
 vi.spyOn(store,'detail').mockResolvedValue({id:'o1'} as never);
 return {tx,engine,store,recalc};
}

describe('Cancelling a line that was already prepared',()=>{
 it('is blocked only when something was charged or is being charged',()=>{
  expect(preparedLineBlockedByPayments({paid:false,pendingAttempts:0})).toBe(false);
  expect(preparedLineBlockedByPayments({paid:true,pendingAttempts:0})).toBe(true);
  expect(preparedLineBlockedByPayments({paid:false,pendingAttempts:1})).toBe(true);
 });
 it('cancels it and recalculates the total when nothing was charged, without a supervisor',async()=>{
  const h=rig();
  await h.store.cancelLine(actor,'o1','l1',{motivo:'El cliente ya no lo quiso'});
  expect(h.tx.comandaLinea.update).toHaveBeenCalledWith(expect.objectContaining({where:{id:'k1'}}));
  expect(h.tx.ordenLinea.update).toHaveBeenCalledWith(expect.objectContaining({where:{id:'l1'}}));
  expect(h.recalc).toHaveBeenCalled();
  expect(h.engine.allowed).toHaveBeenCalledTimes(1);
  expect(h.engine.allowed).toHaveBeenCalledWith(expect.anything(),'waiter','orders.manage','b1');
  const audit=h.tx.eventoAuditoria.create.mock.calls[0][0].data;
  expect(audit.despues).toEqual({preparada:true,noRevertirInventario:true});
 });
 it('refuses once part of the bill was paid',async()=>{
  const h=rig({paid:'10.00'});
  await expect(h.store.cancelLine(actor,'o1','l1',{motivo:'El cliente ya no lo quiso'}))
   .rejects.toBeInstanceOf(ConflictException);
  expect(h.tx.ordenLinea.update).not.toHaveBeenCalled();
 });
 it('refuses while a payment attempt is pending',async()=>{
  const h=rig({pending:1});
  await expect(h.store.cancelLine(actor,'o1','l1',{motivo:'El cliente ya no lo quiso'}))
   .rejects.toBeInstanceOf(ConflictException);
 });
 it('does not look at payments for a line that was never prepared',async()=>{
  const h=rig({prepared:false,paid:'10.00'});
  await h.store.cancelLine(actor,'o1','l1',{motivo:'El cliente ya no lo quiso'});
  expect(h.tx.cuenta.findMany).not.toHaveBeenCalled();
  expect(h.tx.ordenLinea.update).toHaveBeenCalled();
 });
});
