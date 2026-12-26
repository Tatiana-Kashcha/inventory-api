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
