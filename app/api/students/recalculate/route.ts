import { NextResponse } from "next/server";
import { connectDB } from "@/lib/database/connections/mongodb";
import Student from "@/lib/database/models/student";

export async function POST() {
  try {
    await connectDB();

    const students = await Student.find({});
    let updated = 0;

    for (const student of students) {
      // Calculate attendance from existing data
      const evaluations1 = student.curricularUnits1stSemEvaluations || 0;
      const evaluations2 = student.curricularUnits2ndSemEvaluations || 0;
      const enrolled1 = student.curricularUnits1stSemEnrolled || 0;
      const enrolled2 = student.curricularUnits2ndSemEnrolled || 0;

      const totalEvaluations = evaluations1 + evaluations2;
      const totalEnrolled = enrolled1 + enrolled2;

      const attendance =
        totalEnrolled === 0
          ? 100
          : Math.min(100, Math.round((totalEvaluations / totalEnrolled) * 100));

      // Calculate average grade
      const grade1 = student.curricularUnits1stSemGrade || 0;
      const grade2 = student.curricularUnits2ndSemGrade || 0;
      const avg = (grade1 + grade2) / 2;

      // Convert from 0-20 to 0-100 if needed
      const averageGrade =
        avg <= 20
          ? Math.min(100, Math.round((avg / 20) * 100))
          : Math.min(100, Math.round(avg));

      // Update student
      await Student.findByIdAndUpdate(student._id, {
        $set: {
          attendance,
          averageGrade,
        },
      });

      updated++;
      console.log(
        `✅ Updated ${student.name}: attendance=${attendance}%, grade=${averageGrade}%`
      );
    }

    return NextResponse.json({
      success: true,
      updated,
      message: `Recalculated attendance and grades for ${updated} students`,
    });
  } catch (error) {
    console.error("Recalculation failed:", error);
    return NextResponse.json(
      { error: "Failed to recalculate" },
      { status: 500 }
    );
  }
}
