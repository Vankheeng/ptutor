package com.ptutor.backend.repository;

import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.ptutor.backend.entity.Student;

import jakarta.persistence.LockModeType;

public interface StudentRepository extends JpaRepository<Student, UUID> {

    Optional<Student> findByUser_Id(UUID userId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select student from Student student where student.id = :id")
    Optional<Student> findByIdForContractSigning(@Param("id") UUID id);

    @Query("""
            select student
            from Student student
            join fetch student.user user
            left join fetch user.district district
            left join fetch district.province
            where user.id = :userId
            """)
    Optional<Student> findProfileByUserId(@Param("userId") UUID userId);

    @Query("""
            select student from Student student
            join fetch student.user user
            left join fetch user.district district
            left join fetch district.province
            where student.id = :studentId
            """)
    Optional<Student> findPublicProfileById(@Param("studentId") UUID studentId);
}
