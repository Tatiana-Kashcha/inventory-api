# Inventory

The inventory of one small shop and the staff who work with it.

## Language

### Staff

**Staff member**:
A person of the shop who may use the API. Every staff member is either a Storekeeper or an Admin.
_Avoid_: User, employee, worker

**Account**:
The login, password and role with which a Staff member signs in. The login is unique and does not depend on letter case.
_Avoid_: User, profile

**Deactivated account**:
An Account that cannot sign in. It is kept, not deleted, so that the Staff member's past actions keep their author. An Admin can activate it again.
_Avoid_: Deleted, blocked, disabled, banned

**Storekeeper**:
A Staff member who works with the shop's inventory.
_Avoid_: Worker, warehouse worker, employee, clerk

**Admin**:
A Staff member who has every right of a Storekeeper and also manages staff accounts.
_Avoid_: Administrator, owner, manager, superuser

### Stock

**Product**:
A kind of goods the shop keeps in stock. Every Product is counted in exactly one Unit.
_Avoid_: Item, good, article, material

**Movement**:
A record that a quantity of one Product entered or left the shop's stock. Every Movement is a Receipt, an Issue or a Reversal. A Movement is never changed or deleted.
_Avoid_: Transaction, operation, stock change

**Receipt**:
A Movement that brings a Product into stock.
_Avoid_: Delivery, purchase, arrival, incoming

**Issue**:
A Movement that takes a Product out of stock for any reason, a sale included.
_Avoid_: Write-off, sale, shipment, outgoing

**Unit**:
What a Product's quantity is counted in: piece, pack, kilogram, metre or litre. Pieces and packs are counted in whole numbers; kilograms, metres and litres may have up to three decimal places.
_Avoid_: Measure, UOM, dimension

**SKU**:
The code by which staff identify a Product. It is unique and does not depend on letter case.
_Avoid_: Article, product code, barcode

**Reversal**:
A Movement that cancels one mistaken Receipt or Issue by moving the same quantity the opposite way.
_Avoid_: Correction, undo, rollback, storno

**Balance**:
The quantity of a Product in stock right now. It is never negative.
_Avoid_: Stock level, remainder, on-hand
