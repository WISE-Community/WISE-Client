import { Injectable, inject } from '@angular/core';
import { Anonymizer } from '../common/Anonymizer';
import { ConfigService } from './configService';

@Injectable()
export class AnonymizerService {
  private configService = inject(ConfigService);
  private anonymousWorkgroupIdOrders: Map<string, number[]> = new Map<string, number[]>();

  getAnonymousWorkgroupName(periodId: number, workgroupId: number, prefix?: string): string {
    const workgroupIds = this.getAnonymousWorkgroupIdOrder(periodId, workgroupId);
    return new Anonymizer(workgroupId, workgroupIds).getName(prefix);
  }

  private getAnonymousWorkgroupIdOrder(periodId: number, workgroupId: number): number[] {
    const key = `${this.configService.getRunId()}-${periodId}`;
    if (!this.anonymousWorkgroupIdOrders.has(key)) {
      this.anonymousWorkgroupIdOrders.set(
        key,
        (this.configService.getClassmateUserInfos() ?? [])
          .filter(
            (userInfo) => periodId == null || periodId === -1 || userInfo.periodId === periodId
          )
          .map((userInfo) => userInfo.workgroupId)
      );
    }
    const workgroupIds = this.anonymousWorkgroupIdOrders.get(key);
    if (!workgroupIds.includes(workgroupId)) {
      workgroupIds.push(workgroupId);
    }
    return workgroupIds;
  }
}
