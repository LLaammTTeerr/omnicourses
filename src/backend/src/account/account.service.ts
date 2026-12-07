import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AuthService } from '../auth/auth.service.js';
import { SINGLE_KEY_LOCKS } from '../common/advisory-locks.js';
import { Clock } from '../config/clock.js';
import { DAY_MS } from '../config/time.js';
import { SharingService } from '../sharing/sharing.service.js';
import { lockAccountRow, ROW_LOCK } from '../users/account-state.js';
import { User } from '../users/user.entity.js';
import { UsersService } from '../users/users.service.js';
import { wrongPassword } from './account-errors.js';
import { findUserColumns, findUserTables, selectList } from './account-export.js';
import { AccountExportDto, DeletionScheduledDto } from './account.dto.js';
import { ACCOUNT_DELETION_GRACE_DAYS } from './deletion-grace.js';

@Injectable()
export class AccountService {
  constructor(
    private readonly db: DataSource,
    private readonly users: UsersService,
    private readonly auth: AuthService,
    private readonly sharing: SharingService,
    private readonly clock: Clock,
  ) {}

  async export(userId: string): Promise<AccountExportDto> {
    return this.db.transaction('REPEATABLE READ', async (tx) => {
      await tx.query('SET TRANSACTION READ ONLY');
      const [user] = await tx.query(`SELECT ${selectList(await findUserColumns(tx))} FROM "users" WHERE "id" = $1`, [userId]);
      const tables: Record<string, Record<string, unknown>[]> = {};
      for (const t of await findUserTables(tx)) {
        tables[t.table] = await tx.query(`SELECT ${selectList(t.columns)} FROM ${t.qualifiedTable} WHERE user_id = $1`, [userId]);
      }
      return { exportedAt: this.clock.now(), user, tables };
    });
  }

  async requestDeletion(user: User, password: string): Promise<DeletionScheduledDto> {
    if (!(await this.auth.verifyPassword(user, password))) throw wrongPassword();
    const requestedAt = this.clock.now();
    const purgeAfter = new Date(requestedAt.getTime() + ACCOUNT_DELETION_GRACE_DAYS * DAY_MS);
    await this.db.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock($1)', [SINGLE_KEY_LOCKS.accessManager]);
      await lockAccountRow(manager, user.id, ROW_LOCK.update);
      await this.users.markDeletionRequestedWithin(manager, user.id, requestedAt, purgeAfter);
      await this.auth.revokeAllWithin(manager, user.id);
      await this.sharing.stopAllWithin(manager, user.id);
    });
    return { purgeAfter };
  }
}
