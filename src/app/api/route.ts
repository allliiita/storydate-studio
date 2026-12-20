import { NextResponse } from 'next/server';
import { ACTIONS, API_OVERVIEW } from '@/lib/agent-api';

export function GET() {
  return NextResponse.json({ ...API_OVERVIEW, actions: ACTIONS });
}
