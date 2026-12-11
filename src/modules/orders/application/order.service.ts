import {Injectable} from '@nestjs/common';
import type {Principal} from '../../auth/application/auth.service.js';
import {OrderPort} from './ports/order.port.js';

@Injectable()
export class OrderService {
 constructor(private readonly port:OrderPort){}
 detail(actor:Principal,...args:any[]){return this.port.detail(actor,...args);}
 receiptPdf(actor:Principal,...args:any[]){return this.port.receiptPdf(actor,...args);}
 list(actor:Principal,...args:any[]){return this.port.list(actor,...args);}
 worklist(actor:Principal,...args:any[]){return this.port.worklist(actor,...args);}
 quoteOrder(actor:Principal,...args:any[]){return this.port.quoteOrder(actor,...args);}
 create(actor:Principal,...args:any[]){return this.port.create(actor,...args);}
 quickCheckout(actor:Principal,...args:any[]){return this.port.quickCheckout(actor,...args);}
 payAndSend(actor:Principal,...args:any[]){return this.port.payAndSend(actor,...args);}
 edit(actor:Principal,...args:any[]){return this.port.edit(actor,...args);}
 add(actor:Principal,...args:any[]){return this.port.add(actor,...args);}
 editLine(actor:Principal,...args:any[]){return this.port.editLine(actor,...args);}
 cancelLine(actor:Principal,...args:any[]){return this.port.cancelLine(actor,...args);}
 send(actor:Principal,...args:any[]){return this.port.send(actor,...args);}
 cancel(actor:Principal,...args:any[]){return this.port.cancel(actor,...args);}
 moveTable(actor:Principal,...args:any[]){return this.port.moveTable(actor,...args);}
 close(actor:Principal,...args:any[]){return this.port.close(actor,...args);}
}
