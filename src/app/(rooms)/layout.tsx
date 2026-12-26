import { KeptPracticeRoom } from "@/components/kept-practice-room";

export default function RoomsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <KeptPracticeRoom />
      {children}
    </>
  );
}
