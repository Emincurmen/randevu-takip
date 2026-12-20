import { timeToMinutes } from "@/lib/scheduling/working-hours";
import type { AppointmentListItem } from "@/features/appointments/types";

export interface PackedAppointment {
  appointment: AppointmentListItem;
  lane: number;
  laneCount: number;
}

interface EventInterval {
  appointment: AppointmentListItem;
  start: number;
  end: number;
}

/**
 * Cluster-aware lane packing: partitions overlapping appointments into connected
 * clusters so an isolated afternoon card stays full-width even when morning
 * appointments overlapped.
 */
export function packAppointmentsIntoLanes(
  appointments: AppointmentListItem[]
): PackedAppointment[] {
  if (appointments.length === 0) return [];

  const intervals: EventInterval[] = appointments
    .map((appointment) => {
      const start = timeToMinutes(appointment.startTime);
      const rawEnd = timeToMinutes(appointment.endTime);
      return {
        appointment,
        start,
        end: Math.max(rawEnd, start + 5),
      };
    })
    .sort((a, b) => a.start - b.start || b.end - a.end);

  const clusters: EventInterval[][] = [];
  let currentCluster: EventInterval[] = [];
  let clusterMaxEnd = -1;

  for (const item of intervals) {
    if (currentCluster.length === 0) {
      currentCluster = [item];
      clusterMaxEnd = item.end;
    } else if (item.start < clusterMaxEnd) {
      currentCluster.push(item);
      if (item.end > clusterMaxEnd) clusterMaxEnd = item.end;
    } else {
      clusters.push(currentCluster);
      currentCluster = [item];
      clusterMaxEnd = item.end;
    }
  }
  if (currentCluster.length > 0) {
    clusters.push(currentCluster);
  }

  const packed: PackedAppointment[] = [];

  for (const cluster of clusters) {
    const laneEndMinutes: number[] = [];
    const assignments: { appointment: AppointmentListItem; lane: number }[] = [];

    for (const item of cluster) {
      let laneIndex = laneEndMinutes.findIndex((end) => end <= item.start);
      if (laneIndex === -1) {
        laneIndex = laneEndMinutes.length;
        laneEndMinutes.push(item.end);
      } else {
        laneEndMinutes[laneIndex] = item.end;
      }
      assignments.push({ appointment: item.appointment, lane: laneIndex });
    }

    const clusterLaneCount = Math.max(1, laneEndMinutes.length);
    for (const assignment of assignments) {
      packed.push({
        appointment: assignment.appointment,
        lane: assignment.lane,
        laneCount: clusterLaneCount,
      });
    }
  }

  return packed;
}
