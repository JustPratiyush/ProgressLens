import { NextResponse } from "next/server";
import { connectDB } from "@/lib/database/connections/mongodb";
import Student from "@/lib/database/models/student";

export async function POST(req: Request) {
  try {
    const { rows, mapping, replaceAll = false } = await req.json();

    if (!Array.isArray(rows) || !mapping) {
      return NextResponse.json({ message: "Invalid payload" }, { status: 400 });
    }

    if (rows.length === 0) {
      return NextResponse.json(
        { message: "No data rows provided" },
        { status: 400 }
      );
    }

    await connectDB();

    if (replaceAll) {
      await Student.deleteMany({});
      console.log("✅ Cleared all existing students");
    }

    let processed = 0;
    const errors: string[] = [];

    for (const [index, row] of rows.entries()) {
      try {
        // Generate unique student ID
        const studentId = `student-${index + 1}-${Date.now()}`;

        // Extract all 34 features from CSV
        const features = {
          maritalStatus: Number(row[mapping["Marital status"]]) || 0,
          applicationMode: Number(row[mapping["Application mode"]]) || 0,
          applicationOrder: Number(row[mapping["Application order"]]) || 0,
          course: Number(row[mapping["Course"]]) || 0,
          daytimeEveningAttendance:
            Number(row[mapping["Daytime/evening attendance"]]) || 0,
          previousQualification:
            Number(row[mapping["Previous qualification"]]) || 0,
          nationality: Number(row[mapping["Nacionality"]]) || 0,
          mothersQualification:
            Number(row[mapping["Mother's qualification"]]) || 0,
          fathersQualification:
            Number(row[mapping["Father's qualification"]]) || 0,
          mothersOccupation: Number(row[mapping["Mother's occupation"]]) || 0,
          fathersOccupation: Number(row[mapping["Father's occupation"]]) || 0,
          displaced: Number(row[mapping["Displaced"]]) || 0,
          educationalSpecialNeeds:
            Number(row[mapping["Educational special needs"]]) || 0,
          debtor: Number(row[mapping["Debtor"]]) || 0,
          tuitionFeesUpToDate:
            Number(row[mapping["Tuition fees up to date"]]) || 0,
          gender: Number(row[mapping["Gender"]]) || 0,
          scholarshipHolder: Number(row[mapping["Scholarship holder"]]) || 0,
          ageAtEnrollment: Number(row[mapping["Age at enrollment"]]) || 0,
          international: Number(row[mapping["International"]]) || 0,
          curricularUnits1stSemCredited:
            Number(row[mapping["Curricular units 1st sem (credited)"]]) || 0,
          curricularUnits1stSemEnrolled:
            Number(row[mapping["Curricular units 1st sem (enrolled)"]]) || 0,
          curricularUnits1stSemEvaluations:
            Number(row[mapping["Curricular units 1st sem (evaluations)"]]) || 0,
          curricularUnits1stSemApproved:
            Number(row[mapping["Curricular units 1st sem (approved)"]]) || 0,
          curricularUnits1stSemGrade:
            Number(row[mapping["Curricular units 1st sem (grade)"]]) || 0,
          curricularUnits1stSemWithoutEvaluations:
            Number(
              row[mapping["Curricular units 1st sem (without evaluations)"]]
            ) || 0,
          curricularUnits2ndSemCredited:
            Number(row[mapping["Curricular units 2nd sem (credited)"]]) || 0,
          curricularUnits2ndSemEnrolled:
            Number(row[mapping["Curricular units 2nd sem (enrolled)"]]) || 0,
          curricularUnits2ndSemEvaluations:
            Number(row[mapping["Curricular units 2nd sem (evaluations)"]]) || 0,
          curricularUnits2ndSemApproved:
            Number(row[mapping["Curricular units 2nd sem (approved)"]]) || 0,
          curricularUnits2ndSemGrade:
            Number(row[mapping["Curricular units 2nd sem (grade)"]]) || 0,
          curricularUnits2ndSemWithoutEvaluations:
            Number(
              row[mapping["Curricular units 2nd sem (without evaluations)"]]
            ) || 0,
          unemploymentRate: Number(row[mapping["Unemployment rate"]]) || 0,
          inflationRate: Number(row[mapping["Inflation rate"]]) || 0,
          gdp: Number(row[mapping["GDP"]]) || 0,
          target: row[mapping["Target"]] || "Unknown",
        };

        // Calculate metrics for the frontend
        const averageGrade = calculateAverageGrade(features);
        const attendance = calculateAttendance(features);
        const riskScore = calculateRiskScore(
          features,
          averageGrade,
          attendance
        );
        const riskLevel = getRiskLevel(riskScore);

        // Build the complete student payload
        const payload: any = {
          id: studentId,
          name: `Student ${index + 1}`,
          email: `student${index + 1}@example.com`,
          class: `Course ${features.course || "Unknown"}`,

          // Risk metrics (required by frontend)
          riskLevel,
          riskScore,
          attendance,
          averageGrade,
          lastActivity: new Date().toISOString(),

          // All 34 features (for neural network)
          ...features,
        };

        // Insert into MongoDB
        await Student.create(payload);
        processed++;
      } catch (error) {
        console.error(`❌ Failed to process row ${index + 1}:`, error);
        errors.push(`Row ${index + 1}: ${(error as Error).message}`);
      }
    }

    console.log(`✅ Processed ${processed} rows successfully.`);

    if (errors.length > 0) {
      console.error("Errors encountered:", errors);
    }

    return NextResponse.json({
      processed,
      message: `Successfully processed ${processed} out of ${rows.length} rows.`,
      errors: errors.length > 0 ? errors : undefined,
    });
  } catch (error) {
    console.error("Upload error:", error);
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    );
  }
}

// Helper function to calculate average grade from both semesters
function calculateAverageGrade(features: any): number {
  const grade1 = features.curricularUnits1stSemGrade || 0;
  const grade2 = features.curricularUnits2ndSemGrade || 0;

  // Convert to 0-100 scale (assuming original is 0-20 scale)
  const avg = (grade1 + grade2) / 2;
  return Math.min(100, Math.round((avg / 20) * 100));
}

// Helper function to calculate attendance percentage
function calculateAttendance(features: any): number {
  const evaluations1 = features.curricularUnits1stSemEvaluations || 0;
  const evaluations2 = features.curricularUnits2ndSemEvaluations || 0;
  const enrolled1 = features.curricularUnits1stSemEnrolled || 0;
  const enrolled2 = features.curricularUnits2ndSemEnrolled || 0;

  const totalEvaluations = evaluations1 + evaluations2;
  const totalEnrolled = enrolled1 + enrolled2;

  if (totalEnrolled === 0) return 100;

  return Math.min(100, Math.round((totalEvaluations / totalEnrolled) * 100));
}

// Helper function to calculate risk score (0-100)
function calculateRiskScore(
  features: any,
  averageGrade: number,
  attendance: number
): number {
  const target = features.target;

  // If we have the actual target, use it as primary indicator
  if (target === "Dropout") return 85;
  if (target === "Graduate") return 15;

  // Otherwise calculate from academic performance
  const approved1 = features.curricularUnits1stSemApproved || 0;
  const approved2 = features.curricularUnits2ndSemApproved || 0;
  const totalApproved = approved1 + approved2;

  const debtor = features.debtor || 0;
  const tuitionUpToDate = features.tuitionFeesUpToDate || 0;

  // Risk increases with:
  // - Low grades
  // - Low attendance
  // - Few approved units
  // - Being a debtor
  // - Not paying tuition on time

  let risk = 0;

  // Grade contribution (40%)
  risk += (100 - averageGrade) * 0.4;

  // Attendance contribution (30%)
  risk += (100 - attendance) * 0.3;

  // Approved units contribution (20%)
  const approvedPercentage = Math.min(100, (totalApproved / 12) * 100);
  risk += (100 - approvedPercentage) * 0.2;

  // Financial issues (10%)
  if (debtor === 1) risk += 5;
  if (tuitionUpToDate === 0) risk += 5;

  return Math.min(100, Math.max(0, Math.round(risk)));
}

// Helper function to get risk level from risk score
function getRiskLevel(riskScore: number): "safe" | "warning" | "critical" {
  if (riskScore >= 75) return "critical";
  if (riskScore >= 40) return "warning";
  return "safe";
}
