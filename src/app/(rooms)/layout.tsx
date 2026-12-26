import { KeptPracticeRoom } from "@/components/kept-practice-room";

export default function RoomsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <KeptPracticeRoom />
    </>
  );
}
