import { NextResponse } from "next/server";
import { connectDB } from "@/lib/database/connections/mongodb";
import Student from "@/lib/database/models/student";

export async function GET() {
  try {
    await connectDB();

    const students = await Student.find({})
      .select(
        "id name email class riskLevel riskScore unitsApproved enrollmentRate financialRisk academicGrade lastActivity neuralNetworkPrediction"
      )
      .lean()
      .exec();

    const studentsWithDefaults = students.map((student) => ({
      ...student,
      unitsApproved: student.unitsApproved ?? 0,
      enrollmentRate: student.enrollmentRate ?? 0,
      financialRisk: student.financialRisk ?? 0,
      academicGrade: student.academicGrade ?? 0,
      riskScore: student.riskScore ?? 0,
      lastActivity: student.lastActivity || new Date(),
    }));

    return NextResponse.json(studentsWithDefaults);
  } catch (error) {
    console.error("Failed to fetch students:", error);
    return NextResponse.json(
      { error: "Failed to fetch students" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    await connectDB();

    const student = await Student.create(body);
    return NextResponse.json(student, { status: 201 });
  } catch (error) {
    console.error("Failed to create student:", error);
    return NextResponse.json(
      { error: "Failed to create student" },
      { status: 500 }
    );
  }
}
